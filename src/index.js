import dotenv from 'dotenv';
import { FigmaClient } from './figmaClient.js';
import { HTMLGenerator } from './htmlGenerator.js';
import { CSSGenerator } from './cssGenerator.js';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

dotenv.config();

async function main() {
  const { FIGMA_ACCESS_TOKEN, FIGMA_FILE_KEY } = process.env;

  if (!FIGMA_ACCESS_TOKEN || !FIGMA_FILE_KEY) {
    console.error('❌ Missing required environment variables!');
    console.error('Please create a .env file with FIGMA_ACCESS_TOKEN and FIGMA_FILE_KEY');
    process.exit(1);
  }

  console.log('🚀 Starting Figma to HTML/CSS conversion...\n');

  try {
    // Initialize Figma client
    const figmaClient = new FigmaClient(FIGMA_ACCESS_TOKEN);

    // Fetch the Figma file
    console.log('📥 Fetching Figma file...');
    const figmaData = await figmaClient.getFile(FIGMA_FILE_KEY);
    console.log('✅ Figma file fetched successfully\n');

    // Save the raw Figma data for debugging
    mkdirSync('output', { recursive: true });
    writeFileSync('output/figma-data.json', JSON.stringify(figmaData, null, 2));
    console.log('📝 Saved raw Figma data to output/figma-data.json\n');

    // Generate HTML and CSS
    console.log('🔨 Converting to HTML/CSS...');
    const htmlGenerator = new HTMLGenerator();
    const cssGenerator = new CSSGenerator();

    const { html, css, metadata } = await convertFigmaToHTMLCSS(
      figmaData,
      htmlGenerator,
      cssGenerator,
      figmaClient,
      FIGMA_FILE_KEY
    );

    // Write output files
    writeFileSync('output/index.html', html);
    writeFileSync('output/styles.css', css);
    console.log('✅ Generated output/index.html and output/styles.css\n');

    // Print metadata
    console.log('📊 Conversion Statistics:');
    console.log(`   - Total nodes processed: ${metadata.totalNodes}`);
    console.log(`   - Frames: ${metadata.frames}`);
    console.log(`   - Text nodes: ${metadata.textNodes}`);
    console.log(`   - Shape nodes: ${metadata.shapeNodes}`);
    console.log(`   - Images: ${metadata.images}`);

    console.log('\n✨ Conversion complete! Open output/index.html in your browser.\n');
  } catch (error) {
    console.error('❌ Error during conversion:', error.message);
    console.error(error);
    process.exit(1);
  }
}

async function convertFigmaToHTMLCSS(figmaData, htmlGenerator, cssGenerator, figmaClient, fileKey) {
  const metadata = {
    totalNodes: 0,
    frames: 0,
    textNodes: 0,
    shapeNodes: 0,
    images: 0
  };

  // Find the canvas and frames to convert
  const document = figmaData.document;
  const canvas = document.children[0]; // First canvas
  
  if (!canvas) {
    throw new Error('No canvas found in Figma file');
  }

  // Get all top-level frames
  const nodes = canvas.children.filter(child => child.type === 'FRAME');
  
  console.log(`   Found ${nodes.length} frame(s) to convert`);

  // Convert all top-level nodes
  let htmlContent = '';
  let cssRules = [];

  for (const node of nodes) {
    const result = await processNode(node, htmlGenerator, cssGenerator, figmaClient, fileKey, metadata, null, true);
    htmlContent += result.html;
    cssRules.push(...result.css);
  }

  // Build complete HTML
  const html = htmlGenerator.wrapInDocument(htmlContent, figmaData.name);
  const css = cssGenerator.generateStylesheet(cssRules);

  return { html, css, metadata };
}

async function processNode(node, htmlGenerator, cssGenerator, figmaClient, fileKey, metadata, parent = null, isRootFrame = false) {
  metadata.totalNodes++;

  // Track node types
  if (node.type === 'FRAME') metadata.frames++;
  if (node.type === 'TEXT') metadata.textNodes++;
  if (['RECTANGLE', 'ELLIPSE', 'VECTOR', 'LINE', 'POLYGON', 'STAR'].includes(node.type)) {
    metadata.shapeNodes++;
  }

  // Generate CSS for this node
  const cssRules = cssGenerator.generateNodeCSS(node, isRootFrame, parent);

  // Generate HTML
  let childrenHTML = '';
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      const childResult = await processNode(child, htmlGenerator, cssGenerator, figmaClient, fileKey, metadata, node, false);
      childrenHTML += childResult.html;
      cssRules.push(...childResult.css);
    }
  }

  const html = htmlGenerator.generateNodeHTML(node, childrenHTML);

  return { html, css: cssRules };
}

main();

