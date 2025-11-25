export class CSSGenerator {
  generateNodeCSS(node, isRootFrame = false, parent = null) {
    const nodeId = this.sanitizeId(node.id);
    const rules = [];

    const cssProperties = [];

    // Position and size
    if (node.absoluteBoundingBox) {
      const { width, height } = node.absoluteBoundingBox;
      
      // For text nodes with auto-resize, we may want to let them size naturally
      // But still set constraints if needed
      if (node.type === 'TEXT' && node.style?.textAutoResize === 'WIDTH_AND_HEIGHT') {
        // Let text size itself, but set max-width for the bounding box
        cssProperties.push(`max-width: ${width}px`);
      } else {
        cssProperties.push(`width: ${width}px`);
        cssProperties.push(`height: ${height}px`);
      }
      
      // Positioning strategy:
      // - Root frames: relative positioning so they flow in the container
      // - Children with auto layout parent: relative positioning (flex handles it)
      // - Other children: absolute positioning relative to parent
      if (isRootFrame) {
        cssProperties.push(`position: relative`);
        // Don't set left/top for root frames - let them flow naturally
      } else if (parent && parent.layoutMode) {
        // Auto layout children use relative positioning
        cssProperties.push(`position: relative`);
      } else if (parent) {
        // Calculate position relative to parent
        cssProperties.push(`position: absolute`);
        const parentBox = parent.absoluteBoundingBox;
        const { x, y } = node.absoluteBoundingBox;
        const relX = x - parentBox.x;
        const relY = y - parentBox.y;
        cssProperties.push(`left: ${this.formatNumber(relX)}px`);
        cssProperties.push(`top: ${this.formatNumber(relY)}px`);
      }
    }

    // Handle fills based on node type
    if (node.fills && node.fills.length > 0 && node.fills[0].visible !== false) {
      if (node.type === 'TEXT') {
        // For text nodes, fills represent text color
        const fillCSS = this.generateTextColorCSS(node.fills);
        if (fillCSS) {
          cssProperties.push(fillCSS);
        }
      } else {
        // For other nodes, fills are backgrounds
        const fillCSS = this.generateFillCSS(node.fills);
        if (fillCSS) {
          cssProperties.push(fillCSS);
        }
      }
    }

    // Strokes (borders)
    if (node.strokes && node.strokes.length > 0 && node.strokeWeight) {
      const strokeCSS = this.generateStrokeCSS(node.strokes, node.strokeWeight, node.strokeAlign);
      cssProperties.push(...strokeCSS);
    }

    // Border radius
    if (node.cornerRadius !== undefined) {
      cssProperties.push(`border-radius: ${node.cornerRadius}px`);
    } else if (node.rectangleCornerRadii) {
      const [tl, tr, br, bl] = node.rectangleCornerRadii;
      cssProperties.push(`border-radius: ${tl}px ${tr}px ${br}px ${bl}px`);
    }

    // Opacity
    if (node.opacity !== undefined && node.opacity !== 1) {
      cssProperties.push(`opacity: ${node.opacity}`);
    }

    // Effects (shadows, blurs)
    if (node.effects && node.effects.length > 0) {
      const effectsCSS = this.generateEffectsCSS(node.effects);
      cssProperties.push(...effectsCSS);
    }

    // Text styling
    if (node.type === 'TEXT' && node.style) {
      const textCSS = this.generateTextCSS(node.style);
      cssProperties.push(...textCSS);
    }

    // Layout (Auto Layout / Flexbox)
    if (node.layoutMode) {
      const layoutCSS = this.generateLayoutCSS(node);
      cssProperties.push(...layoutCSS);
    }

    // Ellipse shape
    if (node.type === 'ELLIPSE') {
      cssProperties.push(`border-radius: 50%`);
    }

    // Rotation/Transform
    if (node.rotation && node.rotation !== 0) {
      // Convert radians to degrees
      const degrees = (node.rotation * 180 / Math.PI).toFixed(2);
      cssProperties.push(`transform: rotate(${degrees}deg)`);
    }

    // Blend mode
    if (node.blendMode && node.blendMode !== 'NORMAL' && node.blendMode !== 'PASS_THROUGH') {
      const blendMode = this.convertBlendMode(node.blendMode);
      if (blendMode) {
        cssProperties.push(`mix-blend-mode: ${blendMode}`);
      }
    }

    // Overflow
    if (node.clipsContent) {
      cssProperties.push(`overflow: hidden`);
    }

    if (cssProperties.length > 0) {
      rules.push({
        selector: `#${nodeId}`,
        properties: cssProperties
      });
    }

    return rules;
  }

  generateTextColorCSS(fills) {
    // For text nodes, fills represent text color
    const fill = fills.find(f => f.visible !== false);
    if (!fill) return null;

    if (fill.type === 'SOLID') {
      return `color: ${this.rgbaToCSS(fill.color, fill.opacity)}`;
    }
    
    // Gradient text color
    if (fill.type.startsWith('GRADIENT')) {
      const gradient = this.generateGradientCSS(fill);
      if (gradient) {
        return `background: ${gradient.replace('background: ', '')}; -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text`;
      }
    }
    
    return null;
  }

  generateFillCSS(fills) {
    // Take the first visible fill
    const fill = fills.find(f => f.visible !== false);
    if (!fill) return null;

    switch (fill.type) {
      case 'SOLID':
        return `background-color: ${this.rgbaToCSS(fill.color, fill.opacity)}`;
      
      case 'GRADIENT_LINEAR':
      case 'GRADIENT_RADIAL':
      case 'GRADIENT_ANGULAR':
      case 'GRADIENT_DIAMOND':
        return this.generateGradientCSS(fill);
      
      case 'IMAGE':
        // TODO: Handle image fills
        return null;
      
      default:
        return null;
    }
  }

  generateGradientCSS(fill) {
    const stops = fill.gradientStops
      .map(stop => {
        const color = this.rgbaToCSS(stop.color, 1);
        const position = (stop.position * 100).toFixed(2);
        return `${color} ${position}%`;
      })
      .join(', ');

    if (fill.type === 'GRADIENT_LINEAR') {
      // Calculate angle from gradientHandlePositions
      const angle = this.calculateLinearGradientAngle(fill.gradientHandlePositions);
      return `background: linear-gradient(${angle}deg, ${stops})`;
    } else if (fill.type === 'GRADIENT_RADIAL') {
      return `background: radial-gradient(circle, ${stops})`;
    }

    return null;
  }

  calculateLinearGradientAngle(handles) {
    if (!handles || handles.length < 2) return 90;
    
    const [start, end] = handles;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    
    // Convert to CSS angle (0deg = top, 90deg = right)
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);
    angle = 90 - angle; // Adjust for CSS coordinate system
    
    return angle.toFixed(2);
  }

  generateStrokeCSS(strokes, strokeWeight, strokeAlign = 'INSIDE') {
    const properties = [];
    const stroke = strokes.find(s => s.visible !== false);
    
    if (!stroke) return properties;

    if (stroke.type === 'SOLID') {
      const color = this.rgbaToCSS(stroke.color, stroke.opacity);
      
      // Handle stroke alignment
      if (strokeAlign === 'CENTER') {
        properties.push(`border: ${strokeWeight}px solid ${color}`);
      } else if (strokeAlign === 'INSIDE') {
        // Use box-shadow for inside strokes
        properties.push(`box-shadow: inset 0 0 0 ${strokeWeight}px ${color}`);
      } else if (strokeAlign === 'OUTSIDE') {
        // Use outline for outside strokes
        properties.push(`outline: ${strokeWeight}px solid ${color}`);
      }
    }

    return properties;
  }

  generateEffectsCSS(effects) {
    const properties = [];
    const shadows = [];

    for (const effect of effects) {
      if (effect.visible === false) continue;

      switch (effect.type) {
        case 'DROP_SHADOW':
        case 'INNER_SHADOW':
          const shadow = this.generateShadowCSS(effect);
          if (shadow) shadows.push(shadow);
          break;
        
        case 'LAYER_BLUR':
          properties.push(`filter: blur(${effect.radius}px)`);
          break;
        
        case 'BACKGROUND_BLUR':
          properties.push(`backdrop-filter: blur(${effect.radius}px)`);
          break;
      }
    }

    if (shadows.length > 0) {
      properties.push(`box-shadow: ${shadows.join(', ')}`);
    }

    return properties;
  }

  generateShadowCSS(effect) {
    const { offset, radius, color } = effect;
    const x = offset?.x || 0;
    const y = offset?.y || 0;
    const blur = radius || 0;
    const spread = effect.spread || 0;
    const shadowColor = this.rgbaToCSS(color, 1);
    
    const inset = effect.type === 'INNER_SHADOW' ? 'inset ' : '';
    return `${inset}${x}px ${y}px ${blur}px ${spread}px ${shadowColor}`;
  }

  generateTextCSS(style) {
    const properties = [];

    if (style.fontFamily) {
      properties.push(`font-family: "${style.fontFamily}", sans-serif`);
    }

    if (style.fontSize) {
      properties.push(`font-size: ${style.fontSize}px`);
    }

    if (style.fontWeight) {
      properties.push(`font-weight: ${style.fontWeight}`);
    }

    if (style.letterSpacing) {
      properties.push(`letter-spacing: ${style.letterSpacing}px`);
    }

    if (style.lineHeightPx) {
      properties.push(`line-height: ${style.lineHeightPx}px`);
    } else if (style.lineHeightPercent) {
      properties.push(`line-height: ${style.lineHeightPercent}%`);
    }

    if (style.textAlignHorizontal) {
      const align = style.textAlignHorizontal.toLowerCase();
      properties.push(`text-align: ${align}`);
    }

    if (style.textDecoration) {
      properties.push(`text-decoration: ${style.textDecoration.toLowerCase()}`);
    }

    if (style.textCase === 'UPPER') {
      properties.push(`text-transform: uppercase`);
    } else if (style.textCase === 'LOWER') {
      properties.push(`text-transform: lowercase`);
    }

    return properties;
  }

  generateLayoutCSS(node) {
    const properties = [];

    // Auto Layout → Flexbox
    properties.push(`display: flex`);

    // Layout direction
    if (node.layoutMode === 'HORIZONTAL') {
      properties.push(`flex-direction: row`);
    } else if (node.layoutMode === 'VERTICAL') {
      properties.push(`flex-direction: column`);
    }

    // Padding
    if (node.paddingLeft || node.paddingRight || node.paddingTop || node.paddingBottom) {
      const top = node.paddingTop || 0;
      const right = node.paddingRight || 0;
      const bottom = node.paddingBottom || 0;
      const left = node.paddingLeft || 0;
      properties.push(`padding: ${top}px ${right}px ${bottom}px ${left}px`);
    }

    // Item spacing (gap)
    if (node.itemSpacing !== undefined) {
      properties.push(`gap: ${node.itemSpacing}px`);
    }

    // Primary axis alignment
    if (node.primaryAxisAlignItems) {
      const alignment = {
        'MIN': 'flex-start',
        'CENTER': 'center',
        'MAX': 'flex-end',
        'SPACE_BETWEEN': 'space-between'
      }[node.primaryAxisAlignItems];
      if (alignment) {
        properties.push(`justify-content: ${alignment}`);
      }
    }

    // Counter axis alignment
    if (node.counterAxisAlignItems) {
      const alignment = {
        'MIN': 'flex-start',
        'CENTER': 'center',
        'MAX': 'flex-end'
      }[node.counterAxisAlignItems];
      if (alignment) {
        properties.push(`align-items: ${alignment}`);
      }
    }

    return properties;
  }

  rgbaToCSS(color, opacity = 1) {
    if (!color) return 'transparent';
    
    const r = Math.round((color.r || 0) * 255);
    const g = Math.round((color.g || 0) * 255);
    const b = Math.round((color.b || 0) * 255);
    const a = (color.a !== undefined ? color.a : 1) * (opacity !== undefined ? opacity : 1);

    if (a === 1) {
      return `rgb(${r}, ${g}, ${b})`;
    }
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }

  convertBlendMode(figmaBlendMode) {
    const blendModes = {
      'MULTIPLY': 'multiply',
      'SCREEN': 'screen',
      'OVERLAY': 'overlay',
      'DARKEN': 'darken',
      'LIGHTEN': 'lighten',
      'COLOR_DODGE': 'color-dodge',
      'COLOR_BURN': 'color-burn',
      'HARD_LIGHT': 'hard-light',
      'SOFT_LIGHT': 'soft-light',
      'DIFFERENCE': 'difference',
      'EXCLUSION': 'exclusion',
      'HUE': 'hue',
      'SATURATION': 'saturation',
      'COLOR': 'color',
      'LUMINOSITY': 'luminosity'
    };
    return blendModes[figmaBlendMode] || null;
  }

  sanitizeId(id) {
    return 'node-' + id.replace(/[^a-zA-Z0-9]/g, '-');
  }

  formatNumber(num) {
    // Round to 2 decimal places and avoid scientific notation
    if (Math.abs(num) < 0.01) return '0';
    return Math.round(num * 100) / 100;
  }

  generateStylesheet(rules) {
    let css = `/* Generated from Figma */\n\n`;
    css += `* {\n  box-sizing: border-box;\n  margin: 0;\n  padding: 0;\n}\n\n`;
    css += `body {\n  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  min-height: 100vh;\n  background-color: #f5f5f5;\n  padding: 20px;\n}\n\n`;
    css += `.figma-container {\n  position: relative;\n  display: flex;\n  gap: 40px;\n  flex-wrap: wrap;\n  justify-content: center;\n}\n\n`;

    for (const rule of rules) {
      css += `${rule.selector} {\n`;
      for (const prop of rule.properties) {
        css += `  ${prop};\n`;
      }
      css += `}\n\n`;
    }

    return css;
  }
}

