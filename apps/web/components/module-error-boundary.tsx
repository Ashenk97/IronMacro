"use client";

import { Component, type ReactNode } from "react";

/**
 * One bento module can fail without taking the dashboard down.
 * The surface stays pitch black with a hairline and a ghost retry.
 */
export class ModuleErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidUpdate(previous: { resetKey?: string }): void {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex flex-col items-start gap-3 border border-zinc-900 bg-black px-4 py-5">
        <p className="font-sans text-[11px] tracking-[0.16em] text-zinc-400">MODULE SYNC INTERRUPTED</p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="border border-zinc-800 bg-transparent px-3 py-1.5 font-sans text-[11px] tracking-[0.14em] text-zinc-300"
        >
          RETRY
        </button>
      </div>
    );
  }
}
