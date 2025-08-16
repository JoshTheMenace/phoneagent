import { GoalExecutor, DeviceMonitor, DemoRunner } from "./components";

export default function PhonePilotPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                📱 PhonePilot
              </h1>
              <span className="text-sm text-gray-400">
                AI-powered Android automation agent
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm text-gray-400">Connected</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-8">
          {/* Hero Section */}
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-bold">
              Autonomous Android Control
            </h2>
            <p className="text-xl text-gray-400 max-w-3xl mx-auto">
              Control your Android device with natural language using advanced AI agents.
              PhonePilot combines vision analysis, intelligent planning, and precise execution
              to automate complex mobile workflows.
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
              <div className="text-2xl mb-2">🧠</div>
              <h3 className="text-lg font-semibold mb-2">AI Planning</h3>
              <p className="text-gray-400 text-sm">
                Cerebras-powered planner breaks down complex goals into executable steps
              </p>
            </div>
            
            <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
              <div className="text-2xl mb-2">👁️</div>
              <h3 className="text-lg font-semibold mb-2">Vision Analysis</h3>
              <p className="text-gray-400 text-sm">
                Gemini vision model analyzes screenshots and UI elements for precise targeting
              </p>
            </div>
            
            <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
              <div className="text-2xl mb-2">🔄</div>
              <h3 className="text-lg font-semibold mb-2">PAOV Loop</h3>
              <p className="text-gray-400 text-sm">
                Plan → Act → Observe → Verify cycle ensures reliable automation
              </p>
            </div>
          </div>

          {/* Control Panels */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            <div className="space-y-8">
              <GoalExecutor />
              <DemoRunner />
            </div>
            
            <div className="space-y-8">
              <DeviceMonitor />
              
              {/* Quick Actions */}
              <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
                <h2 className="text-xl font-bold text-white mb-4">⚡ Quick Actions</h2>
                <div className="grid grid-cols-2 gap-3">
                  <button className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-md transition-colors text-sm">
                    Wake Device
                  </button>
                  <button className="bg-green-600 hover:bg-green-700 text-white p-3 rounded-md transition-colors text-sm">
                    Take Screenshot
                  </button>
                  <button className="bg-purple-600 hover:bg-purple-700 text-white p-3 rounded-md transition-colors text-sm">
                    Dump UI
                  </button>
                  <button className="bg-orange-600 hover:bg-orange-700 text-white p-3 rounded-md transition-colors text-sm">
                    Home Button
                  </button>
                </div>
              </div>

              {/* Example Goals */}
              <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
                <h2 className="text-xl font-bold text-white mb-4">💡 Example Goals</h2>
                <div className="space-y-2 text-sm">
                  <div className="bg-gray-800 p-3 rounded border border-gray-600">
                    <p className="text-gray-300">
                      "Open Camera, flip to front camera, take a photo, and share it to Slack #general"
                    </p>
                  </div>
                  <div className="bg-gray-800 p-3 rounded border border-gray-600">
                    <p className="text-gray-300">
                      "Unlock the phone with PIN and check notifications"
                    </p>
                  </div>
                  <div className="bg-gray-800 p-3 rounded border border-gray-600">
                    <p className="text-gray-300">
                      "Open Hinge, capture 3 profile screenshots with funny comments"
                    </p>
                  </div>
                  <div className="bg-gray-800 p-3 rounded border border-gray-600">
                    <p className="text-gray-300">
                      "Send a text message to John saying 'Running late, be there in 10'"
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* System Architecture */}
          <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
            <h2 className="text-xl font-bold text-white mb-4">🏗️ System Architecture</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
              <div className="text-center">
                <div className="bg-blue-900 p-4 rounded-lg mb-2">
                  <div className="text-2xl mb-1">🎯</div>
                  <div className="font-medium">Goal Input</div>
                </div>
                <p className="text-gray-400">Natural language goals</p>
              </div>
              
              <div className="text-center">
                <div className="bg-purple-900 p-4 rounded-lg mb-2">
                  <div className="text-2xl mb-1">🧠</div>
                  <div className="font-medium">AI Planner</div>
                </div>
                <p className="text-gray-400">Cerebras LLM planning</p>
              </div>
              
              <div className="text-center">
                <div className="bg-green-900 p-4 rounded-lg mb-2">
                  <div className="text-2xl mb-1">👁️</div>
                  <div className="font-medium">Vision Analysis</div>
                </div>
                <p className="text-gray-400">Gemini screenshot analysis</p>
              </div>
              
              <div className="text-center">
                <div className="bg-orange-900 p-4 rounded-lg mb-2">
                  <div className="text-2xl mb-1">🤖</div>
                  <div className="font-medium">ADB Execution</div>
                </div>
                <p className="text-gray-400">Device automation</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 border-t border-gray-700 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center text-gray-400">
            <p>PhonePilot - Built with Mastra.ai, Cerebras, and Gemini</p>
            <p className="text-sm mt-2">Hackathon Demo • Android 11+ Required • ADB Debug Mode</p>
          </div>
        </div>
      </footer>
    </div>
  );
}