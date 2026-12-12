import { useEffect, useRef, useState } from 'react'
import { BrowserOpenURL } from '../wailsjs/runtime/runtime'
import type { AppState, CreateOpts, DataRootChoice } from './types'
import { api } from './wails'

export const tahoeVM = 'tahoe-26'
const driver = 'builtin.driver.reims-macos'
const plugin = 'builtin.macos.autoinstall'
const guestLang = 'en-US:0'
const consentKey = 'tahoe-launch.apple-sla.v1'
const tahoeOfflineImage = /(?:^|[\\/])macOS-Tahoe-26(?:\.\d+)*(?:-[a-z0-9]+)?-offline-installer\.img$/i
const recoveryForbidden = /osrecovery\.apple\.com answered HTTP 403/i

type Stage = 'prepare' | 'runtime' | 'image' | 'start'

export function TahoeLaunch({ state, onOpened }: { state: AppState; onOpened: () => void }) {
  const [accepted, setAccepted] = useState(() => localStorage.getItem(consentKey) === 'yes')
  const [stage, setStage] = useState<Stage>('prepare')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [allowLocalImage, setAllowLocalImage] = useState(false)
  const [drives, setDrives] = useState<DataRootChoice[]>([])
  const [selectedPath, setSelectedPath] = useState('')
  const [progress, setProgress] = useState<number>()
  const started = useRef(false)
  const submitting = useRef(false)

  async function waitForTask(id: string, label: string) {
    for (;;) {
      const task = (await api.GetTasks() ?? []).find((item) => item.id === id)
      if (!task) throw new Error(`Задача загрузки потеряна (${label}).`)
      if (task.status === 'done') return task.result
      if (task.status !== 'running') throw new Error(task.error || `Загрузка прервана (${label}).`)
      setProgress(task.percent >= 0 ? task.percent : undefined)
      await new Promise((resolve) => setTimeout(resolve, 750))
    }
  }

  async function launch(localImage?: string) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setMessage('')
    setProgress(undefined)
    try {
      setStage('prepare')
      let live = await api.GetState()
      if (live.host.whpx !== 'ready') {
        if (live.host.whpx === 'unsupported') throw new Error('Требуется совместимый Windows x64.')
        if (live.host.pending_hypervisor_boot !== 'auto') {
          if (!(await api.SetHypervisorBoot(true))) throw new Error('Для запуска необходимо разрешить включение платформы виртуализации Windows.')
        }
        throw new Error('Перезагрузите Windows и снова откройте этот EXE. Подготовка продолжится автоматически.')
      }
      if (live.needs_setup) {
        if (!selectedPath) throw new Error('Выберите диск для установки.')
        const path = selectedPath.replace(/reims-go$/i, 'tahoe-launch')
        const check = await api.CheckDataRoot(path)
        if (check.error) throw new Error(check.error)
        if (check.free_gb < 80) throw new Error('На выбранном диске нужно не менее 80 ГБ свободного места.')
        await api.CompleteSetup(path)
        live = await api.GetState()
      }
      if (!live.active_runtime) {
        setStage('runtime')
        await waitForTask(await api.InstallRuntimeOnline('latest'), 'движок')
        setProgress(undefined)
        live = await api.GetState()
      }
      if (live.vm_list_error) throw new Error(live.vm_list_error)
      let vm = live.vms?.find((item) => item.name === tahoeVM)
      if (!vm) {
        setStage('image')
        const media = localImage ? [] : await api.LocalTahoeMedia() ?? []
        const bundledImage = media.sort((left, right) => right.localeCompare(left, undefined, { numeric: true }))[0]
        const cached = localImage || bundledImage ? [] : await api.ListInstallers() ?? []
        let image: string | undefined = localImage ?? bundledImage ?? cached.find((item) =>
          item.kind === 'offline' && !item.partial && tahoeOfflineImage.test(item.path)
        )?.path
        if (!image) {
          const releases = await api.ListOfflineReleases()
          const version = releases?.find((item) => /^26(?:\.|$)/.test(item.version))?.version
          if (!version) throw new Error('В текущем каталоге Apple нет установщика Tahoe 26.')
          image = await waitForTask(await api.DownloadInstaller(version), 'установщик Tahoe')
          if (!image || !tahoeOfflineImage.test(image)) throw new Error('Загрузка завершилась, но путь к образу Tahoe не получен.')
          setProgress(undefined)
        }
        const opts: CreateOpts = {
          name: tahoeVM, dir: '',
          source_mode: 'installer', installer: image,
          cpus: Math.min(4, live.host.logical_cpus), memory: '8G', disk_size: '128G',
          disk_mode: 'copy', disk_controller: 'nvme',
          graphics: live.host.recommended_gpu ? 'reims-vgpu' : 'vmware-svga',
          gpu: live.host.recommended_gpu?.vulkan_icd ?? 'auto', displays: 1, resolution: "1280x800",
          guest_lang: guestLang, network: false, audio: true, logs: true, start: false,
        }
        await api.CreateVM(opts)
        live = await api.GetState()
        vm = live.vms?.find((item) => item.name === tahoeVM)
      }
      setStage('start')
      const detail = await api.GetVMDetail(tahoeVM)
      if (detail.has_installer || detail.recovery_mode) {
        const status = await api.GetAutoInstallStatus(plugin, driver, tahoeVM)
        if (status?.status === 'running' && vm?.state === 'running') {
          // A live installation already owns the VM.
        } else {
          const check = await api.PreflightAutoInstall(plugin, driver, tahoeVM, guestLang)
          if (check.ready === false && check.can_download_ocr === true) {
            await api.DownloadAutoInstallOCR(plugin, '')
          }
          await api.StartAutoInstall({
            plugin_id: plugin, driver_id: driver, vm_name: tahoeVM, guest_lang: guestLang,
            mode: 'recovery_only', sla_accepted: true, start_vm_if_stopped: true,
            full_name: '', account_name: '', password: '',
          })
        }
      } else if (vm?.state === 'running') {
        await api.FocusVMWindow(driver, tahoeVM)
      } else if (vm?.state === 'suspended') {
        await api.ResumeVM(driver, tahoeVM)
      } else {
        await api.StartVM(driver, tahoeVM)
      }
      onOpened()
    } catch (error) {
      const reason = String(error)
      if (recoveryForbidden.test(reason)) {
        setAllowLocalImage(true)
        setMessage('Сервис восстановления Apple отклонил запрос (HTTP 403). Можно повторить загрузку или открыть уже готовый офлайн-образ Tahoe 26.')
      } else {
        setMessage(reason)
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  async function chooseLocalImage() {
    try {
      const path = await api.PickFile('Открыть офлайн-образ macOS Tahoe 26', '*.img')
      if (!path) return
      if (!tahoeOfflineImage.test(path)) {
        setMessage('Нужен готовый образ Reims вида macOS-Tahoe-26.x-…-offline-installer.img.')
        return
      }
      await launch(path)
    } catch (error) {
      setMessage(String(error))
    }
  }

  useEffect(() => {
    if (!state.needs_setup) return
    let cancelled = false
    api.SuggestDataRoots().then((items) => {
      if (cancelled) return
      const choices = (items ?? []).filter((item) => !item.external)
      setDrives(choices)
      if (!choices.length) setMessage('Не найден внутренний диск для установки.')
    }).catch((error) => { if (!cancelled) setMessage(String(error)) })
    return () => { cancelled = true }
  }, [state.needs_setup])

  useEffect(() => {
    if (started.current || !accepted || state.needs_setup) return
    started.current = true
    void launch()
  }, [accepted, state.needs_setup])

  const labels = {
    prepare: 'Проверяем Windows и подготавливаем папку',
    runtime: 'Скачиваем и проверяем движок виртуализации',
    image: 'Скачиваем Tahoe у Apple и создаём виртуальный диск',
    start: 'Открываем окно macOS',
  }
  return (
    <main style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 32 }}>
      <section style={{ width: 'min(540px, 100%)', display: 'grid', gap: 16 }}>
        <h1>macOS Tahoe 26</h1>
        {busy && <p role="status">{labels[stage]}{progress === undefined ? '…' : ` · ${Math.round(progress)}%`}</p>}
        {busy && stage === 'image' && <p>Первое скачивание может занять некоторое время.</p>}
        {message && <p role="alert">{message}</p>}
        {!accepted && <p>Приложение скачает компоненты и установит macOS в локальную виртуальную машину. После установки macOS предложит создать пользователя.</p>}
        {!accepted && (
          <button type="button" className="link-btn" onClick={() => BrowserOpenURL('https://www.apple.com/legal/sla/docs/macOSTahoe.pdf')}>
            Открыть лицензию Apple
          </button>
        )}
        {state.needs_setup && !busy && (
          <label style={{ display: 'grid', gap: 8 }}>
            Диск для macOS
            <select value={selectedPath} onChange={(event) => setSelectedPath(event.target.value)}>
              <option value="" disabled>Выберите диск</option>
              {drives.map((drive) => (
                <option key={drive.path} value={drive.path} disabled={drive.free_gb < 80}>
                  {drive.path.replace(/reims-go$/i, 'tahoe-launch')} · свободно {Math.floor(drive.free_gb)} ГБ
                </option>
              ))}
            </select>
            <small>Здесь будут храниться установщик и виртуальный диск. Нужно от 80 ГБ свободного места.</small>
          </label>
        )}
        {!busy && (
          <button type="button" className="btn btn-primary" disabled={state.needs_setup && !selectedPath} onClick={() => {
            started.current = true
            if (!accepted) {
              localStorage.setItem(consentKey, 'yes')
              setAccepted(true)
            }
            void launch()
          }}>
            {accepted ? 'Продолжить' : 'Принять лицензию и начать установку'}
          </button>
        )}
        {!busy && accepted && allowLocalImage && (
          <button type="button" className="btn" onClick={() => void chooseLocalImage()}>
            Открыть офлайн-образ Tahoe
          </button>
        )}
        {!busy && state.safe_mode && <p>Безопасный режим может отключать автоматизацию установки.</p>}
      </section>
    </main>
  )
}
