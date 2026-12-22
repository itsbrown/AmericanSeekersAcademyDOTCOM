import { useEffect } from "react";
import {
  createBrowserAgentCheckInHost,
  startAgentCheckIn,
} from "@/lib/agentCheckIn";

export default function AgentCheckIn() {
  useEffect(() => {
    const controller = new AbortController();
    void startAgentCheckIn(createBrowserAgentCheckInHost(), controller.signal);
    return () => {
      controller.abort();
    };
  }, []);

  return null;
}
