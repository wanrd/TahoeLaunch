import type { useAppUpdate } from '../lib/useAppUpdate'
import { Button } from '../ui/controls'
import { Modal } from '../ui/dialog'

export function TahoeUpdateNotice({ update, runningVMCount }: {
  update: ReturnType<typeof useAppUpdate>
  runningVMCount: number
}) {
  if (!update.noticeOpen) return null
  const downloading = update.starting || update.phase === 'downloading'
  const busy = downloading || update.installing
  const percent = update.task && update.task.percent >= 0 ? Math.round(update.task.percent) : null
  let message = 'Нажмите «Обновить», чтобы скачать новую версию. После проверки файла TahoeLaunch перезапустится автоматически.'
  if (downloading) message = percent === null ? 'Скачиваем обновление…' : `Скачиваем обновление · ${percent}%`
  if (update.installing) message = 'Устанавливаем обновление и перезапускаем TahoeLaunch…'
  return (
    <Modal title={`Доступно обновление TahoeLaunch ${update.info?.latest ?? ''}`}
      closeLabel="Позже" dismissable={!update.installing} onClose={update.hideNotice}>
      <div className="stack-2" style={{ padding: 'var(--sp-4)' }}>
        <p role="status">{message}</p>
        {downloading && <progress aria-label="Загрузка обновления" max={100} value={percent ?? undefined} style={{ width: '100%' }} />}
        {!busy && runningVMCount > 0 && <p>Во время перезапуска лаунчера обмен файлами и буфером обмена с macOS временно прервётся.</p>}
        {update.error && <p role="alert">{update.error}</p>}
      </div>
      <div className="dialog-foot">
        <span />
        <span className="hstack">
          <Button variant="ghost" disabled={update.installing} onClick={update.hideNotice}>Позже</Button>
          <Button variant="primary" busy={busy} onClick={update.updateAndRestart}>
            {update.error ? 'Повторить обновление' : 'Обновить'}
          </Button>
        </span>
      </div>
    </Modal>
  )
}
