import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean; message: string };

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Erro inesperado." };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("App render crash:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0a",
          color: "#ededed",
          fontFamily: "system-ui, sans-serif",
          padding: "24px",
        }}>
          <div style={{
            width: "min(100%, 480px)",
            background: "#141414",
            border: "1px solid #333",
            borderRadius: "16px",
            padding: "28px",
            textAlign: "center",
          }}>
            <p style={{ fontSize: "12px", fontWeight: 700, color: "#ef4444", textTransform: "uppercase", letterSpacing: "0.08em" }}>Creative Box</p>
            <h1 style={{ fontSize: "1.25rem", margin: "12px 0 8px" }}>Falha ao abrir a interface</h1>
            <p style={{ margin: 0, color: "#888", fontSize: "13px", lineHeight: 1.6, wordBreak: "break-word" }}>
              {this.state.message}
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
