const previewAgents =
  /WhatsApp|facebookexternalhit|facebookcatalog|Facebot|meta-external|bot\b|crawler|spider|SkypeUriPreview|vkShare|quora link preview|tumblr|Pinterest|Google-InspectionTool/iu;

export function isPreviewAgent(agent: string) {
  return previewAgents.test(agent);
}
