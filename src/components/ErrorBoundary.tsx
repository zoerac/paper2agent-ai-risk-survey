import { Component, type ErrorInfo, type ReactNode } from "react";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[NanoCitation] UI crashed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center bg-paper p-8">
        <div className="max-w-lg rounded-lg border border-hairline bg-card p-6 shadow-sm">
          <p className="eyebrow">界面异常</p>
          <h1 className="mt-1 font-serif text-xl">工作台渲染出错</h1>
          <pre className="mt-3 overflow-auto rounded bg-parchment p-3 font-mono text-xs text-ink-soft">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-4 rounded-md bg-ink px-3 py-1.5 text-sm text-paper"
          >
            重试渲染
          </button>
        </div>
      </div>
    );
  }
}
