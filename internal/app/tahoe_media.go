package app

import (
	"os"
	"path/filepath"
	"regexp"
)

var tahoeMediaName = regexp.MustCompile(`(?i)^macOS-Tahoe-26(\.\d+)*(-[a-z0-9]+)?-offline-installer\.img$`)

// LocalTahoeMedia lists bundled installer images beside the launcher.
func (a *App) LocalTahoeMedia() ([]string, error) {
	exe, err := os.Executable()
	if err != nil {
		return nil, err
	}
	dir := filepath.Dir(exe)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var images []string
	for _, entry := range entries {
		if entry.Type().IsRegular() && tahoeMediaName.MatchString(entry.Name()) {
			images = append(images, filepath.Join(dir, entry.Name()))
		}
	}
	return images, nil
}
