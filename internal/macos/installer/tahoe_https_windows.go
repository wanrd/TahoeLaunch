//go:build tahoe_https

package installer

import _ "embed"

//go:embed tahoe-media/reims-util.exe
var windowsHTTPSUtil []byte

func init() {
	bundledHTTPSUtil = windowsHTTPSUtil
}
