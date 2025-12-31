# LinkPitch Capturer - Chrome Extension MVP

A Chrome extension that captures the visible area of the current tab and sends it to an n8n webhook for analysis.

## Features

- 📸 Capture visible tab area as PNG screenshot
- 🚀 Send screenshot + URL to n8n webhook
- 🎨 Modern, clean UI with status feedback
- ⚡ Vanilla JavaScript (no build process required)

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top-right corner)
3. Click "Load unpacked"
4. Select the `linkpitch-extension` folder
5. The extension icon should appear in your toolbar

## Usage

1. Navigate to any webpage you want to analyze
2. Click the LinkPitch Capturer extension icon
3. Click "📸 페이지 분석 시작" button
4. Wait for the upload to complete
5. Check the status message for success/error feedback

## Technical Details

### Manifest V3
- **Permissions**: `activeTab`, `scripting`
- **Format**: PNG screenshots
- **API**: `chrome.tabs.captureVisibleTab`

### Webhook Endpoint
- **URL**: `https://n8n.linkpitch.co.kr/webhook-test/analyze-url`
- **Method**: POST
- **Payload**:
  ```json
  {
    "url": "https://example.com",
    "image": "base64_encoded_image_string"
  }
  ```

### Files Structure
```
linkpitch-extension/
├── manifest.json       # Extension configuration (Manifest V3)
├── popup.html          # Extension popup UI
├── popup.css           # Styling
├── popup.js            # Core functionality
└── README.md           # This file
```

## Error Handling

The extension handles the following error scenarios:
- **Network errors**: CORS or connection issues
- **Server errors**: HTTP error responses
- **Tab access errors**: Unable to capture current tab

All errors are displayed in the status area with appropriate messaging.

## Notes

- Icon files (icon16.png, icon48.png, icon128.png) are referenced in manifest.json but not included. You can add your own icons or remove these references.
- The extension requires an active internet connection to send data to the webhook.
- CORS must be properly configured on the n8n webhook endpoint.
