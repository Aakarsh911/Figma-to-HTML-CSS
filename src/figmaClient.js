import fetch from 'node-fetch';

export class FigmaClient {
  constructor(accessToken) {
    this.accessToken = accessToken;
    this.baseURL = 'https://api.figma.com/v1';
  }

  async getFile(fileKey) {
    const url = `${this.baseURL}/files/${fileKey}`;
    const response = await fetch(url, {
      headers: {
        'X-Figma-Token': this.accessToken
      }
    });

    if (!response.ok) {
      throw new Error(`Figma API error: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  }

  async getImage(fileKey, nodeIds, scale = 2, format = 'png') {
    const url = `${this.baseURL}/images/${fileKey}?ids=${nodeIds.join(',')}&scale=${scale}&format=${format}`;
    const response = await fetch(url, {
      headers: {
        'X-Figma-Token': this.accessToken
      }
    });

    if (!response.ok) {
      throw new Error(`Figma API error: ${response.status} ${response.statusText}`);
    }

    return await response.json();
  }

  async downloadImage(imageUrl) {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new Error(`Failed to download image: ${response.status}`);
    }
    return await response.buffer();
  }
}

