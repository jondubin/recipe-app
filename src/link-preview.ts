export interface LinkPreview {
  title: string | null;
  imageUrl: string | null;
}

export async function fetchLinkPreview(url: string): Promise<LinkPreview> {
  const response = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`);
  if (!response.ok) throw new Error(`Preview fetch failed (${response.status})`);

  const data = await response.json();
  if (data.status !== "success") throw new Error("Could not read that page");

  return {
    title: data.data?.title ?? null,
    imageUrl: data.data?.image?.url ?? null,
  };
}
