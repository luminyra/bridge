import { ErrorAlert } from "@luminyra/console/error-alert";
import { Component, type ReactNode } from "react";

// Failure keeps what goes wrong in one console from taking the page with it.
export class Failure extends Component<{ className?: string; onFailure?: () => void; children: ReactNode }, { error: Error | null }> {
  override state = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch() {
    this.props.onFailure?.();
  }

  override render() {
    return this.state.error ? <ErrorAlert error={this.state.error} className={this.props.className} /> : this.props.children;
  }
}
