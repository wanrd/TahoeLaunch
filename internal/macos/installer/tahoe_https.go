package installer

import (
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
)

var bundledHTTPSUtil []byte

// materializeHTTPSUtil installs the embedded utility under a content-addressed
// name. Existing runtime utilities are left in place.
func materializeHTTPSUtil(cacheDir string) (string, error) {
	sum := sha256.Sum256(bundledHTTPSUtil)
	dir := filepath.Join(cacheDir, "tahoe-launch")
	path := filepath.Join(dir, fmt.Sprintf("reims-util-https-%x.exe", sum[:12]))
	if existing, err := os.ReadFile(path); err == nil && sha256.Sum256(existing) == sum {
		return path, nil
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	tmp, err := os.CreateTemp(dir, "*.exe.part")
	if err != nil {
		return "", err
	}
	defer os.Remove(tmp.Name())
	_, writeErr := tmp.Write(bundledHTTPSUtil)
	closeErr := tmp.Close()
	if writeErr != nil {
		return "", writeErr
	}
	if closeErr != nil {
		return "", closeErr
	}
	if err := os.Rename(tmp.Name(), path); err != nil {
		return "", err
	}
	return path, nil
}
