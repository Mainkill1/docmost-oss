// AI chat is a commercial feature not available in this self-hosted OSS build.
// The home-page prompt entry point is neutralized; the state type is kept as a
// minimal local definition so remaining consumers stay type-consistent.
export type HomeAiPromptInitialState = {
  initialContent: string;
  initialMentions: unknown[];
  initialAttachments: unknown[];
};

export default function HomeAiPrompt() {
  return null;
}
