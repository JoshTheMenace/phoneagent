# Claude Agent SDK Phone Automation

This directory contains the **Claude Agent SDK-based orchestrator** for PhonePilot - an alternative to the Mastra-based agent system that uses Anthropic's official Claude Agent SDK.

## 🎯 Overview

The Claude SDK implementation provides a more streamlined, autonomous agent system for Android phone automation by leveraging:

- **Claude Agent SDK**: Official Anthropic SDK for building autonomous agents
- **MCP (Model Context Protocol)**: Custom tools exposed via MCP servers
- **Native Claude Capabilities**: Built-in planning, reasoning, and tool use
- **Simplified Architecture**: Single agent with comprehensive tool access

## 🏗️ Architecture

### Components

```
claude-sdk/
├── adb-tools-mcp.ts    # MCP server with all ADB tools
├── executor.ts          # Claude SDK-based executor
├── demo.ts             # Standalone demo script
├── index.ts            # Main exports
└── README.md           # This file
```

### How It Works

1. **MCP Server** (`adb-tools-mcp.ts`): Exposes all Android automation capabilities as MCP tools
   - Device tools (info, wake, keyevent)
   - App tools (launch, list, get current)
   - Input tools (tap, swipe, type)
   - UI tools (dump, find, tap by text/desc)
   - Media tools (screenshot)

2. **Executor** (`executor.ts`): Orchestrates phone automation using Claude Agent SDK
   - Accepts natural language goals
   - Streams execution with real-time logging
   - Manages tool permissions and hooks
   - Returns detailed execution results

3. **Integration**: Works alongside the existing Mastra-based system
   - Can be toggled via `useClaudeSdk` parameter
   - Uses same ADB wrapper and tools
   - Compatible with existing UI

## 🚀 Usage

### Prerequisites

1. **Anthropic API Key**: Set your API key as an environment variable
   ```bash
   export ANTHROPIC_API_KEY="your-api-key-here"
   ```

2. **Connected Android Device**: Ensure ADB is set up and device is connected
   ```bash
   adb devices  # Should show your device
   ```

### Running the Demo

The demo script provides a quick way to test the Claude SDK implementation:

```bash
# Run default example (device info)
npm run demo:sdk

# Run specific example with device serial
npm run demo:sdk [device-serial] [example-index]
```

**Available Examples**:
- `0`: Simple Device Info (5 turns)
- `1`: Wake and Unlock (3 turns)
- `2`: Launch Camera (5 turns)
- `3`: Complex Task - Camera + Front Flip + Photo (15 turns)

**Example**:
```bash
# Run camera launch example
npm run demo:sdk "" 2

# Run with specific device
npm run demo:sdk ABC123 3
```

### Using in Server Actions

The executor is integrated into the Next.js server actions:

```typescript
import { claudeSdkExecutor } from '@/claude-sdk';

const result = await claudeSdkExecutor.executeGoal('Open camera and take a photo', {
  deviceSerial: 'ABC123',
  maxTurns: 20,
  model: 'sonnet',
  verbose: true
});
```

### Programmatic Usage

```typescript
import { ClaudeSdkExecutor } from './claude-sdk';

const executor = new ClaudeSdkExecutor(true); // true = verbose

const result = await executor.executeGoal(
  'Wake up the device and launch YouTube',
  {
    deviceSerial: 'ABC123',
    maxTurns: 15,
    model: 'sonnet'
  }
);

console.log('Success:', result.success);
console.log('Steps:', result.stepsExecuted);
console.log('Summary:', result.summary);
```

## 🛠️ Available Tools

All tools are exposed via the MCP server with the prefix `mcp__adb__`:

### Device Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `device_get_info` | Get screen size, density, orientation, focused app | `serial?` |
| `device_wake` | Wake and unlock device | `includeSwipe?`, `serial?` |
| `device_keyevent` | Send key events (BACK, HOME, POWER) | `key`, `serial?` |

### App Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `app_launch` | Launch app via intent | `packageOrAction`, `action?`, `data?`, `category?`, `serial?` |
| `app_get_current` | Get current foreground app | `serial?` |
| `app_list_installed` | List all installed apps | `serial?` |

### Input Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `input_tap` | Tap at coordinates | `x`, `y`, `serial?` |
| `input_swipe` | Swipe gesture | `x1`, `y1`, `x2`, `y2`, `duration?`, `serial?` |
| `input_type_text` | Type text | `text`, `serial?` |

### UI Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `ui_dump` | Dump UI hierarchy | `serial?` |
| `ui_find_by_text` | Find elements by text | `text`, `exact?`, `serial?` |
| `ui_find_by_desc` | Find by content-description | `desc`, `exact?`, `serial?` |
| `ui_tap_by_text` | Find and tap by text | `text`, `exact?`, `serial?` |
| `ui_tap_by_desc` | Find and tap by description | `desc`, `exact?`, `serial?` |

### Media Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `media_screenshot` | Take screenshot | `savePath?`, `serial?` |

## 🔧 Configuration

### Executor Options

```typescript
interface ExecutionOptions {
  deviceSerial?: string;    // Device serial or auto-detect
  maxTurns?: number;        // Max conversation turns (default: 50)
  model?: "sonnet" | "opus" | "haiku";  // Claude model
  verbose?: boolean;        // Enable detailed logging
}
```

### Allowed Tools

The executor restricts Claude to only use safe, relevant tools:
- All `mcp__adb__*` tools
- `Bash` (for device operations)
- `Read`, `Write` (for file operations)
- `TodoWrite` (for tracking progress)

## 📊 Comparison: Claude SDK vs Mastra

| Feature | Claude SDK | Mastra |
|---------|-----------|--------|
| **Orchestration** | Native Claude Agent SDK | Mastra framework |
| **Agents** | Single autonomous agent | 3 agents (PhonePilot, Planner, Analyzer) |
| **Planning** | Built-in Claude reasoning | Separate Cerebras planner |
| **Vision** | Claude's multimodal | Separate Gemini analyzer |
| **Tools** | MCP server | Mastra tools |
| **Complexity** | Simpler, fewer moving parts | More modular, more complex |
| **Autonomy** | Fully autonomous | Guided PAOV loop |
| **Dependencies** | Claude SDK only | Mastra + Cerebras + Gemini |

## 🎯 When to Use Each System

### Use Claude SDK When:
- ✅ You want maximum autonomy
- ✅ You prefer simpler architecture
- ✅ You want to leverage Claude's native capabilities
- ✅ You're okay with potentially higher API costs
- ✅ You want to use the latest Claude models

### Use Mastra When:
- ✅ You need fine-grained control over execution
- ✅ You want to use different LLMs for different tasks
- ✅ You need the explicit PAOV loop structure
- ✅ You want more predictable behavior
- ✅ You need custom verification logic

## 🔮 Future Enhancements

- [ ] **Enhanced UI Analysis**: Integrate vision tools for screenshot analysis
- [ ] **Custom Hooks**: Add pre/post tool execution hooks
- [ ] **Streaming UI**: Real-time execution updates in the web UI
- [ ] **Batch Operations**: Execute multiple goals in sequence
- [ ] **Tool Learning**: Cache successful tool sequences
- [ ] **Error Recovery**: Automatic retry with alternative strategies
- [ ] **Performance Metrics**: Track success rates and execution times

## 📚 Resources

- [Claude Agent SDK Docs](https://docs.claude.com/en/api/agent-sdk/overview)
- [MCP Protocol Docs](https://modelcontextprotocol.io/)
- [Claude Agent SDK GitHub](https://github.com/anthropics/claude-agent-sdk-typescript)
- [PhonePilot Main README](../README.md)

## 🐛 Troubleshooting

### "ANTHROPIC_API_KEY not set"
```bash
export ANTHROPIC_API_KEY="sk-ant-..."
```

### "No device found"
```bash
adb devices  # Check if device is connected
adb kill-server && adb start-server  # Restart ADB
```

### "Agent directory not found"
The executor automatically creates the `agent/` directory, but you can create it manually:
```bash
mkdir -p agent
```

### Tool execution fails
Check that the device is connected and responsive:
```bash
adb shell input tap 100 100  # Should tap the screen
```

## 🤝 Contributing

This is a new experimental feature. Feedback and improvements welcome!

Areas for contribution:
- Additional MCP tools
- Better error handling
- Performance optimizations
- Documentation improvements
- Example workflows
