import { Component, type ErrorInfo, type ReactNode } from "react";

interface ViewerErrorBoundaryProps {
  children: ReactNode;
  resetKey: string;
}

interface ViewerErrorBoundaryState {
  error: Error | null;
}

export class ViewerErrorBoundary extends Component<
  ViewerErrorBoundaryProps,
  ViewerErrorBoundaryState
> {
  state: ViewerErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): ViewerErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[dwg-viewer] viewer render failure", {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });
  }

  componentDidUpdate(prevProps: ViewerErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="viewer-shell">
        <div className="viewer-placeholder">
          <strong>Viewer rendering failed</strong>
          <span>{this.state.error.message}</span>
          <button
            className="secondary-button"
            type="button"
            onClick={() => this.setState({ error: null })}
          >
            Reset viewer
          </button>
        </div>
      </div>
    );
  }
}
