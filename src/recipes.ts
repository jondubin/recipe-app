import { getClient } from "./dropbox-auth";

const RECIPES_PATH = "/recipes.json";

export interface Recipe {
  id: string;
  title: string;
  sourceUrl: string;
  imageUrl: string;
  tried: boolean;
  ingredients: string[];
  steps: string[];
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export async function loadRecipes(): Promise<Recipe[]> {
  const client = await getClient();
  try {
    const response = await client.filesDownload({ path: RECIPES_PATH });
    const blob: Blob = (response.result as unknown as { fileBlob: Blob }).fileBlob;
    const text = await blob.text();
    return JSON.parse(text) as Recipe[];
  } catch (err) {
    const summary = (err as { error?: { error_summary?: string } })?.error?.error_summary;
    if (summary?.startsWith("path/not_found")) {
      return [];
    }
    throw err;
  }
}

export async function saveRecipes(recipes: Recipe[]): Promise<void> {
  const client = await getClient();
  await client.filesUpload({
    path: RECIPES_PATH,
    mode: { ".tag": "overwrite" },
    contents: JSON.stringify(recipes, null, 2),
  });
}

export function newRecipeId(): string {
  return crypto.randomUUID();
}
