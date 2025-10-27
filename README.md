# 📱 PhonePilot - AI-Powered Android Automation

> **Hackathon Project**: 🏆 **2nd Place Winner** at the Just Build x Redo AI Agent hackathon. An autonomous Android device controller using multimodal AI agents, built with TypeScript, Mastra.ai, Cerebras, and Gemini.

PhonePilot is a sophisticated AI agent that reads phone UI, plans actions, and executes them via ADB using a robust **Plan → Act → Observe → Verify (PAOV)** loop. The agent converts natural-language goals into reliable, selector-first device operations.

## 🎥 Demo Video

Watch PhonePilot in action: [YouTube Demo](https://www.youtube.com/watch?v=otLwivWkeIg)

## 🎯 Mission Statement

Build a multimodal agent that reads the phone UI, plans actions, and executes them via ADB using a robust Plan → Act → Observe → Verify (PAOV) loop. The agent exposes simple natural-language goals (e.g., "Open Camera, flip, take a photo, share to Slack") and converts them to reliable, selector-first device operations.

## ✨ Core Capabilities

- **Goal-to-Plan**: Convert user instruction to a step plan
- **Selector-First Actions**: Prefer acting by UI selectors (text/content-desc/resource-id) extracted from UIAutomator dump
- **Closed-Loop Verification**: After every action: re-dump UI → verify expected state change → retry if needed
- **Toolbox**: A typed set of tools ("tap", "open app", "type text", "share image", etc.) accessible to the agent
- **Observability**: Structured step logs with UI snapshots and success/failure signals

## 🏗️ System Architecture

```
User Goal → Planner (Cerebras) → Vision Analysis (Gemini) → ADB Executor → Device Action → UI Verification → Continue/Complete
```

### Components

- **Planner LLM (Cerebras)**: Fast step planning & reflection
- **Vision/Analyzer LLM (Gemini)**: Screenshot & UI XML analysis for element targeting
- **Executor (TypeScript)**: ADB wrapper tools with verification
- **Next.js UI**: Real-time control interface with device monitoring

## 🛠️ Tech Stack

- **Framework**: Mastra.ai agent framework
- **LLMs**: 
  - Cerebras (llama3.1-8b) for fast planning
  - Gemini (gemini-1.5-flash) for vision analysis
- **Frontend**: Next.js with TypeScript and Tailwind CSS
- **Device Control**: ADB CLI wrapper
- **Target**: Android 11+ (USB or TCP/IP ADB)

## 📋 Prerequisites

- **Node.js 20+**
- **ADB** (Android Debug Bridge) in PATH
- **Android device** with USB debugging enabled
- **API Keys**:
  - Cerebras API key
  - Google Gemini API key

## 🚀 Quick Start

### 1. Clone and Install

```bash
git clone <repository>
cd phoneagent
npm install
```

### 2. Environment Setup

Create a `.env.local` file:

```env
CEREBRAS_API_KEY=your_cerebras_api_key
GOOGLE_API_KEY=your_gemini_api_key
PHONE_PIN=your_phone_pin_for_demos
```

### 3. Connect Android Device

```bash
# Enable USB debugging on your Android device
# Connect via USB or setup wireless debugging

# Verify connection
adb devices

# For wireless debugging (Android 11+)
adb pair <ip>:<pair_port> <pairing_code>
adb connect <ip>:<adb_port>
```

### 4. Run Integration Tests

```bash
npm run test:integration
```

### 5. Start the Application

```bash
# Terminal 1: Start Mastra dev server
npm run dev:mastra

# Terminal 2: Start Next.js
npm run dev
```

### 6. Open the UI

Visit [http://localhost:3000/phonepilot](http://localhost:3000/phonepilot)

## 🎬 Demo Scripts

PhonePilot includes three pre-built demo scenarios:

### Demo A: Unlock with PIN
```bash
npm run demo:unlock <your_pin> [device_serial] [mode]

# Example
npm run demo:unlock 1234
```

### Demo B: Hinge Roast
```bash
npm run demo:hinge [profile_count] [device_serial] [mode]

# Example  
npm run demo:hinge 3
```

### Demo C: Camera to Slack
```bash
npm run demo:camera [channel] [slack_package] [device_serial] [mode]

# Example
npm run demo:camera general com.Slack
```

## 🔧 Available Tools

### Device & System
- `device.getInfo()` - Get device dimensions, orientation, focus
- `device.wake()` / `device.sleep()` - Power management
- `device.unlockWithSwipe()` - Swipe to unlock
- `device.keyevent(code)` - Send key events

### App & Intents
- `app.launch()` - Launch apps with intents
- `app.openUrl()` - Open URLs
- `app.forceStop()` - Kill apps
- `app.monkeyLaunch()` - Quick app launch

### Input & Navigation
- `input.tap()` - Tap coordinates
- `input.swipe()` - Swipe gestures
- `input.longPress()` - Long press
- `input.typeText()` - Type text (ADB-escaped)

### UI Dump & Query
- `ui.dump()` - Get UI hierarchy XML
- `ui.parse()` - Parse XML to UiNode objects
- `ui.findByText/Desc/Res()` - Find UI elements
- `ui.tapNode()` - Tap UI elements
- `ui.waitForText()` - Wait for text to appear

### Media & Share
- `media.screenshot()` - Capture screen
- `media.recordScreen()` - Record video
- `media.latestImageUri()` - Get latest photo URI
- `share.sendImage()` - Share images via intents

## 🎯 Example Goals

Try these natural language goals in the UI:

- "Open Camera, flip to front camera, take a photo, and share it to Slack #general with message 'Taken just now 📸'"
- "Unlock the phone with PIN and check notifications"
- "Open Hinge, capture 3 profile screenshots with witty comments"
- "Send a text message to John saying 'Running late, be there in 10'"
- "Take a screenshot and save it to the gallery"
- "Open Settings, go to WiFi, and connect to 'MyNetwork'"

## 🔄 PAOV Loop Details

The Plan → Act → Observe → Verify loop ensures reliable automation:

1. **Perceive**: Screenshot + UI dump to understand current state
2. **Plan**: Cerebras LLM determines next action toward goal
3. **Act**: Execute action via ADB tools
4. **Observe**: Re-capture UI state after action
5. **Verify**: Check expected outcomes (text appears, focus changes)
6. **Reflect**: Success → continue, Failure → retry or recover

## 📁 Project Structure

```
phoneagent/
├── mastra/
│   ├── agents/
│   │   ├── phonepilot-agent.ts    # Main orchestrating agent
│   │   ├── planner-agent.ts       # Cerebras planning agent
│   │   └── analyzer-agent.ts      # Gemini vision agent
│   ├── tools/adb/
│   │   ├── device-tools.ts        # Device control tools
│   │   ├── app-tools.ts           # App management tools
│   │   ├── input-tools.ts         # Input/gesture tools
│   │   ├── ui-tools.ts            # UI interaction tools
│   │   ├── media-tools.ts         # Media/sharing tools
│   │   └── helper-tools.ts        # Utility tools
│   ├── exec/
│   │   └── executor.ts            # PAOV loop executor
│   ├── demos/
│   │   ├── unlock.ts              # PIN unlock demo
│   │   ├── hingeRoast.ts          # Hinge profile roasting
│   │   └── cameraToSlack.ts       # Camera sharing demo
│   └── index.ts                   # Mastra configuration
├── app/phonepilot/
│   ├── page.tsx                   # Main UI page
│   ├── components.tsx             # React components
│   └── actions.ts                 # Server actions
└── test-integration.ts            # Integration tests
```

## 🧪 Testing

### Integration Tests
```bash
npm run test:integration
```

Tests include:
- Mastra agent registration
- ADB tool functionality
- Coordinate scaling
- UI parsing and element finding
- Device connection (when available)

### Manual Testing
1. Connect an Android device
2. Run a simple goal: "Take a screenshot"
3. Check device for screenshot file
4. Verify UI shows successful execution

## 🎨 UI Features

The Next.js interface provides:

- **Real-time device monitoring**
- **Goal execution with step-by-step progress**
- **Demo suite runner**
- **Device information display**
- **Quick action buttons**
- **Example goals and system architecture overview**

## 🔒 Security & Permissions

PhonePilot operates with standard ADB permissions only (no rooting required). It:

- Uses content URIs for secure file access
- Respects app sandboxing
- Only performs actions that ADB normally allows
- Includes input validation and error handling

## 🚧 Known Limitations

- Requires ADB debugging to be enabled
- Performance depends on device responsiveness
- Some apps may have anti-automation measures
- Complex gestures may need fine-tuning
- Network latency affects wireless ADB

## 🏆 Success Criteria

- ✅ End-to-end demo reliability ≥ 90% within known device layout
- ✅ Each step logged, verified, and visually indicated before execution
- ✅ Demos complete in < 90 seconds live
- ✅ Structured tool output with success/failure signals
- ✅ Selector-first automation with pixel fallback

## 🛣️ Roadmap

**Immediate (Hackathon)**:
- ✅ Core PAOV loop implementation
- ✅ All demo scenarios working
- ✅ UI with real-time monitoring
- ✅ Integration tests

**Future Enhancements**:
- AR overlays showing next actions
- Voice control integration
- Multi-device orchestration
- Custom workflow builder
- Performance analytics
- Cloud deployment options

## 🤝 Contributing

This is a hackathon project, but contributions are welcome:

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.

## 🙏 Acknowledgments

- **Mastra.ai** for the excellent agent framework
- **Cerebras** for fast LLM inference
- **Google Gemini** for multimodal vision capabilities
- **Android ADB** for device automation capabilities

---

**Built for hackathon fun! 🚀**

For questions or issues, please check the integration tests first, then open an issue with:
- Device model and Android version
- ADB connection status
- Error logs from the console
- Steps to reproduce the issue
