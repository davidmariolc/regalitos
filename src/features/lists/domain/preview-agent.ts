const previewAgents =
  /^(?:WhatsApp|Pinterest|tumblr)\b|facebookexternalhit|facebookcatalog|Facebot|meta-external|bot\b|crawler|spider|SkypeUriPreview|vkShare|quora link preview|Google-InspectionTool/iu;

export function isPreviewAgent(agent: string) {
  return previewAgents.test(agent);
}
