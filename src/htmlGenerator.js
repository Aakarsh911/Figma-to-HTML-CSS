export class HTMLGenerator {
  generateNodeHTML(node, childrenHTML = '') {
    const nodeId = this.sanitizeId(node.id);
    const className = this.generateClassName(node);

    // Handle different node types
    switch (node.type) {
      case 'TEXT':
        return this.generateTextNode(node, nodeId, className);
      
      case 'FRAME':
      case 'GROUP':
        return this.generateContainerNode(node, nodeId, className, childrenHTML);
      
      case 'RECTANGLE':
      case 'ELLIPSE':
      case 'VECTOR':
      case 'LINE':
      case 'POLYGON':
      case 'STAR':
        return this.generateShapeNode(node, nodeId, className);
      
      default:
        // For unknown types, still wrap children
        if (childrenHTML) {
          return `<div id="${nodeId}" class="${className}">\n${childrenHTML}</div>\n`;
        }
        return '';
    }
  }

  generateTextNode(node, nodeId, className) {
    const text = node.characters || '';
    return `<div id="${nodeId}" class="${className}">${this.escapeHTML(text)}</div>\n`;
  }

  generateContainerNode(node, nodeId, className, childrenHTML) {
    return `<div id="${nodeId}" class="${className}">\n${childrenHTML}</div>\n`;
  }

  generateShapeNode(node, nodeId, className) {
    // Shapes are rendered as divs with CSS styling
    return `<div id="${nodeId}" class="${className}"></div>\n`;
  }

  generateClassName(node) {
    const type = node.type.toLowerCase();
    const safeName = node.name ? this.sanitizeName(node.name) : 'unnamed';
    return `figma-${type} ${safeName}`;
  }

  sanitizeId(id) {
    return 'node-' + id.replace(/[^a-zA-Z0-9]/g, '-');
  }

  sanitizeName(name) {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  escapeHTML(text) {
    const div = { textContent: text };
    const textarea = { value: text };
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  wrapInDocument(bodyContent, title = 'Figma Design') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.escapeHTML(title)}</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
<div class="figma-container">
${bodyContent}
</div>
</body>
</html>`;
  }
}

