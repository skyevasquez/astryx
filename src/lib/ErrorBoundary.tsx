import React, { Component, ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  handleReset = () => {
    localStorage.removeItem("astryx_user");
    window.location.href = "/login";
  };

  render() {
    if (this.state.hasError) {
      return (
        <Center axis="both" style={{ height: "100vh", background: "var(--color-background-body)" }}>
          <Stack gap="4" style={{ textAlign: "center", maxWidth: 400 }}>
            <Text type="display-3" weight="bold">Something went wrong</Text>
            <Text type="body" color="secondary">
              {this.state.error?.message || "An unexpected error occurred"}
            </Text>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 8 }}>
              <Button variant="primary" label="Try Again" onClick={() => window.location.reload()} />
              <Button variant="secondary" label="Clear &amp; Sign Out" onClick={this.handleReset} />
            </div>
          </Stack>
        </Center>
      );
    }
    return this.props.children;
  }
}
