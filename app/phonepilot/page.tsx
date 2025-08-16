import { GoalExecutor, DeviceMonitor, PhoneScreenMirror } from "./components";

export default function PhonePilotPage() {
  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Header */}
      <header className="glass border-b border-white/10 animate-slide-in-up">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="h-16 sm:h-20 flex items-center justify-center">
            <h1 className="text-xl sm:text-2xl font-bold text-white neon-blue tracking-wide">
              PhonePilot
            </h1>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 relative">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
          {/* Hero */}
          <section className="text-center mb-12 sm:mb-16 animate-fade-in">
            <h2 className="text-3xl sm:text-4xl lg:text-6xl font-bold text-white mb-4 sm:mb-6 bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
              Android Automation
              <br />
              <span className="neon-green">Refined</span>
            </h2>
            <p className="text-lg sm:text-xl text-white/70 max-w-3xl mx-auto leading-relaxed px-4">
              A modern, reliable interface for planning and executing intelligent ADB automation on your device.
              <br className="hidden sm:block" />
              <span className="text-cyan-300 font-medium">Experience the future of mobile automation.</span>
            </p>
            <div className="mt-6 sm:mt-8 flex justify-center">
              <div className="w-16 sm:w-24 h-1 bg-gradient-to-r from-cyan-400 to-purple-400 rounded-full animate-pulse-glow"></div>
            </div>
          </section>

          {/* Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 mb-6 sm:mb-8">
            <div className="animate-slide-in-up">
              <GoalExecutor />
            </div>
            <div className="animate-slide-in-up animation-delay-200">
              <DeviceMonitor />
            </div>
          </div>

                     <div className="animate-slide-in-up animation-delay-400">
             <PhoneScreenMirror />
           </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="glass border-t border-white/10 animate-fade-in animation-delay-400">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="text-center">
            <p className="text-white/50 text-sm mb-2">Built for modern Android automation</p>
            <div className="flex justify-center space-x-2 sm:space-x-4 text-xs text-white/30 flex-wrap">
              <span>Powered by ADB</span>
              <span className="hidden sm:inline">•</span>
              <span>AI-Driven</span>
              <span className="hidden sm:inline">•</span>
              <span>Real-time</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}