# TahoeLaunch

TahoeLaunch запускает виртуальную машину macOS Tahoe в отдельном окне Windows. Лаунчер основан на [Reims-Go v0.2.16](https://github.com/Nwflower/Reims-Go/tree/v0.2.16) и использует движок Reims vGPU.

## Установка

1. Скачайте `TahoeLaunch.exe` из [GitHub Releases](https://github.com/wanrd/TahoeLaunch/releases).
2. Запустите EXE на Windows 10 или 11 x64 с включённой аппаратной виртуализацией.
3. Выберите диск для установщика и виртуального диска. Нужно не менее 80 ГБ свободного места.
4. Примите условия Apple и дождитесь скачивания и запуска установщика. Если Windows попросит включить Windows Hypervisor Platform, перезагрузите ПК и снова откройте EXE.

Для первой установки требуется интернет. Лаунчер скачивает движок Reims и запрашивает установщик у Apple по HTTPS. Готовый офлайн-образ формата Reims можно положить рядом с EXE. Лицензия Apple ограничивает использование и виртуализацию macOS оборудованием Apple.

## Обновления

При выходе новой версии в TahoeLaunch появляется окно с кнопкой «Обновить». Программа скачает обновление и перезапустится автоматически. Проверка выполняется при запуске, каждые 15 минут и при возвращении в окно лаунчера. Новые версии скачиваются из этого репозитория. Приложение проверяет SHA‑256 файла и заменяет EXE при перезапуске. Если у вас версия без канала обновлений, замените её на текущий EXE один раз.

## Сборка

Соберите интерфейс командой `pnpm --dir frontend install --frozen-lockfile`, затем `pnpm --dir frontend build`. Для встроенного загрузчика возьмите соответствующий архив исходников reims-util из релиза, соберите Windows x64 утилиту и поместите её в `internal/macos/installer/tahoe-media/reims-util.exe`.

Сборка релиза выполняется Go 1.26 с тегами `desktop,production,tahoe_https` и аргументами линковщика `-H windowsgui -X github.com/Nwflower/reims-go/internal/version.Version=v0.2.18 -X github.com/Nwflower/reims-go/internal/version.TahoeReleasesRepo=wanrd/TahoeLaunch`. Целевая платформа `windows/amd64`.

Лицензия лаунчера — Apache 2.0. Сведения о компонентах и изменениях находятся в [NOTICE.md](NOTICE.md).
