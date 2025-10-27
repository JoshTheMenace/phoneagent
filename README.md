# 📱 PhonePilot - AI-Powered Android Automation

> **Hackathon Project**: 🏆 **2nd Place Winner** at the Just Build x Redo AI Agent hackathon. An autonomous Android device controller using multimodal AI agents, built with TypeScript, Mastra.ai, Cerebras, and Gemini.

PhonePilot is a sophisticated AI agent that reads phone UI, plans actions, and executes them via ADB using a robust **Plan → Act → Observe → Verify (PAOV)** loop. The agent converts natural-language goals into reliable, selector-first device operations.

## 🎥 Demo Video

Watch PhonePilot in action: [YouTube Demo](https://www.youtube.com/watch?v=otLwivWkeIg)

## 🏗️ How It Works

```
User Goal → Planner (Cerebras) → Vision Analysis (Gemini) → ADB Executor → Device Action → UI Verification → Continue/Complete
```

- **Planner LLM (Cerebras)**: Fast step planning & reflection using llama3.1-8b
- **Vision LLM (Gemini)**: Screenshot & UI XML analysis for element targeting using gemini-1.5-flash
- **Executor (TypeScript)**: ADB wrapper with closed-loop verification
- **Frontend**: Next.js with real-time device monitoring

## 🛠️ Tech Stack

- **Framework**: Mastra.ai agent framework
- **LLMs**: Cerebras (planning) + Gemini (vision)
- **Frontend**: Next.js, TypeScript, Tailwind CSS
- **Device Control**: ADB CLI wrapper
- **Target**: Android 11+

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- ADB (Android Debug Bridge) in PATH
- Android device with USB debugging enabled
- API keys for Cerebras and Google Gemini

### Setup

```bash
# Clone and install
git clone <repository>
cd phoneagent
npm install

# Create .env.local
CEREBRAS_API_KEY=your_cerebras_api_key
GOOGLE_API_KEY=your_gemini_api_key

# Connect device
adb devices

# Start servers
npm run dev:mastra  # Terminal 1
npm run dev         # Terminal 2

# Open UI
# Visit http://localhost:3000/phonepilot
```

## 🎯 Example Goals

Try these natural language commands:

- "Open Camera, flip to front camera, take a photo, and share it to Slack"
- "Take a screenshot and save it to the gallery"
- "Open Settings and go to WiFi"

## 🧪 Testing

```bash
npm run test:integration
```

## 🛣️ Roadmap

**Future Enhancements**:
- Voice control integration
- Multi-device orchestration
- AR overlays showing next actions
- Custom workflow builder

## 📄 License

MIT License - see LICENSE file for details.

## 🙏 Acknowledgments

Built with **Mastra.ai**, **Cerebras**, **Google Gemini**, and **Android ADB**.

---

**Built for hackathon fun! 🚀**
