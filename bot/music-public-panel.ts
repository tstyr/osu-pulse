import type { InteractionReplyOptions, Message } from "discord.js";

export function sendPublicMusicPanel(interaction: { followUp: (options: InteractionReplyOptions) => Promise<Message> }, panel: InteractionReplyOptions) {
  // A new follow-up, not editReply: editing a private selector cannot make it public.
  return interaction.followUp({ ...panel, flags: [], allowedMentions: { parse: [] } });
}
