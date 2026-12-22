import React from "react";
import { isChunkLoadError, triggerSafeChunkReload } from "../utils/lazyWithRetry";

class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error) {
    if (isChunkLoadError(error)) {
      triggerSafeChunkReload();
    }
  }

  handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-6 text-center font-poppins">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
            <h2 className="text-xl font-bold text-gray-900 mb-2">
              {this.state.isChunkError ? "Page Update Needed" : "Something went wrong"}
            </h2>
            <p className="text-sm text-gray-600 mb-6">
              {this.state.isChunkError
                ? "A newer version of the app was loaded. Please refresh the page to continue."
                : "An unexpected error occurred while loading this page."}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-6 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
            >
              Refresh Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ChunkErrorBoundary;
