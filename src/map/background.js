import * as twgl from 'twgl.js';
import * as topojson from 'topojson-client';

import griddedVert from './gridded.vert';
import griddedFrag from './gridded.frag';
import vectorVert from './vector.vert';
import vectorFrag from './vector.frag';
import colormapFrag from './colormap.frag';

import { glDraw, griddedArrays } from './webgl.js';

export default class MapBackground {
  constructor(gl, options) {
    // private variables with corresponding public setters
    this._data = options.data;
    this._colormap = options.colormap;
    this._domain = options.domain;
    this._scale = options.scale;
    this._baseColor = options.baseColor;

    // private variables (no setters)
    this._gl = gl;
    this._gl.enable(gl.BLEND);
    this._gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this._maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this._dataTextureDimensions = getDataTextureDimensions(
      this._data, this._maxTextureSize);

    this._programs = this._createPrograms();
    this._buffers = this._createBuffers(options.vectorData);
    this._textures = this._createTextures();
    this._framebuffers = this._createFramebuffers();

    this._mapDataToColors();
    this._dataNeedsRecolor = false;
  }

  set data(d) {
    this._data = d;

    this._textures.gridded.forEach(t => this._gl.deleteTexture(t));
    this._textures.data.forEach(t => this._gl.deleteTexture(t));
    this._gl.deleteFramebuffer(this._framebuffers.gridded.framebuffer);

    this._dataTextureDimensions = getDataTextureDimensions(
      this._data, this._maxTextureSize);

    this._textures.gridded = this._createGriddedTextures();
    this._textures.data = this._createDataTextures();
    this._framebuffers = this._createFramebuffers();
    this._dataNeedsRecolor = true;
  }

  set colormap(c) {
    this._colormap = c;
    this._gl.deleteTexture(this._textures.colormap);
    this._textures.colormap = this._createColormapTexture();
    this._dataNeedsRecolor = true;
  }

  set domain(d) {
    this._domain = d;
    this._dataNeedsRecolor = true;
  }

  set scale(s) {
    this._scale = s;
    this._dataNeedsRecolor = true;
  }

  set baseColor(b) {
    this._baseColor = b;
    this._dataNeedsRecolor = true;
  }

  set vectorData(d) {
    console.log('[MapBackground] vectorData setter called, data type:', d?.type);
    console.log('[MapBackground] Is FeatureCollection?', d?.type === 'FeatureCollection');
    console.log('[MapBackground] Features count:', d?.features?.length);
    console.log('[MapBackground] Current buffers count:', Object.keys(this._buffers.vectors).length);
    
    Object.values(this._buffers.vectors).forEach(vector =>  {
      this._gl.deleteBuffer(vector.indices);
    });
    this._buffers.vectors = this._createVectorBuffers(d);
    
    console.log('[MapBackground] New buffers count:', Object.keys(this._buffers.vectors).length);
    console.log('[MapBackground] Buffer names:', Object.keys(this._buffers.vectors).slice(0, 10));
  }

  drawGriddedData(sharedUniforms) {
    if (this._dataNeedsRecolor) {
      this._mapDataToColors();
      this._dataNeedsRecolor = false;
    }
    for (let i = 0; i < this._textures.gridded.length / 16; i++) {
      let textures = Object.fromEntries(
        this._textures.gridded
          .slice(i * 16, i * 16 + 16)
          .map((t, j) => [`u_texture${j}`, t])
      );
      glDraw(this._gl, this._programs.gridded, this._buffers.gridded, {
        ...textures,
        u_gridWidth: this._data.width,
        u_gridHeight: this._data.height,
        u_maxTextureSize: this._maxTextureSize,
        u_textureBatchNumber: i,
        ...sharedUniforms,
      });
    }
  }

  drawVectorData(sharedUniforms, colors) {
    for (const [name, color] of Object.entries(colors)) {
      let bufferInfo = this._buffers.vectors[name];
      if (bufferInfo !== undefined) {
        glDraw(this._gl, this._programs.vector, bufferInfo, {
          u_color: color.map((v, i) => i === 3 ? v : v / 255),
          ...sharedUniforms,
        }, this._gl.LINES);
      }
    }
  }

  _createPrograms() {
    return {
      gridded: twgl.createProgramInfo(this._gl, [griddedVert, griddedFrag]),
      vector: twgl.createProgramInfo(this._gl, [vectorVert, vectorFrag]),
      colormap: twgl.createProgramInfo(this._gl, [griddedVert, colormapFrag]),
    };
  }

  _createBuffers(vectorData) {
    let gridded = twgl.createBufferInfoFromArrays(this._gl, griddedArrays);
    return {
      gridded: gridded,
      vectors: this._createVectorBuffers(vectorData),
      colormap: gridded,
    };
  }

  _createVectorBuffers(data) {
    let buffers = {};

    // Check if data is TopoJSON (has 'objects' and 'arcs' properties) or GeoJSON (has 'type' and 'features')
    const isTopoJSON = data.objects && data.arcs;
    const isGeoJSON = data.type === 'FeatureCollection' && Array.isArray(data.features);

    if (isTopoJSON) {
      // Handle TopoJSON format
      for (const [name, obj] of Object.entries(data.objects)) {
        buffers[name] = createBufferInfoFromTopojson(this._gl, data, obj);
      }
    } else if (isGeoJSON) {
      // Handle GeoJSON format - group features by a property or use index
      // IMPORTANT: The naming logic here must match the naming logic in App.svelte fetchVectorData()
      // NOTE: Check more specific properties first (districts/subdistricts) before provinces,
      // because districts and subdistricts also have pro_en property
      // NOTE: Use codes or combined names to ensure uniqueness (districts/subdistricts can have same names)
      for (let i = 0; i < data.features.length; i++) {
        const feature = data.features[i];
        // Use different property names based on the file type (must match App.svelte)
        let name;
        if (feature.properties?.tam_code || feature.properties?.tam_en) {
          // Subdistricts file - check first because subdistricts have all three properties
          const tamName = feature.properties.tam_en || feature.properties.tam_th || '';
          const ampName = feature.properties.amp_en || '';
          const proName = feature.properties.pro_en || '';
          const tamCode = feature.properties.tam_code || '';
          // Use code if available, otherwise combine all names
          name = tamCode || (proName && ampName && tamName ? `${proName}_${ampName}_${tamName}` : tamName) || feature.id || `feature_${i}`;
        } else if (feature.properties?.amp_code || feature.properties?.amp_en) {
          // Districts file - check second because districts have both amp_en and pro_en
          const ampName = feature.properties.amp_en || feature.properties.amp_th || '';
          const proName = feature.properties.pro_en || '';
          const ampCode = feature.properties.amp_code || '';
          // Use code if available, otherwise combine province + district name
          name = ampCode || (proName && ampName ? `${proName}_${ampName}` : ampName) || feature.id || `feature_${i}`;
        } else if (feature.properties?.pro_en) {
          // Provinces file - check last because it's the least specific
          name = feature.properties.pro_en || feature.properties.pro_th || feature.id || `feature_${i}`;
        } else {
          // Fallback
          name = feature.id || feature.properties?.name || `feature_${i}`;
        }
        buffers[name] = createBufferInfoFromGeojson(this._gl, feature);
      }
    } else if (data.type === 'Feature') {
      // Single GeoJSON feature
      const name = data.id || data.properties?.name || 'feature';
      buffers[name] = createBufferInfoFromGeojson(this._gl, data);
    } else {
      // Try to handle as TopoJSON for backward compatibility
      for (const [name, obj] of Object.entries(data.objects || {})) {
        buffers[name] = createBufferInfoFromTopojson(this._gl, data, obj);
      }
    }
    return buffers;
  }

  _createTextures() {
    return {
      gridded: this._createGriddedTextures(),
      data: this._createDataTextures(),
      colormap: this._createColormapTexture(),
    };
  }

  _createGriddedTextures() {
    let options = {
      mag: this._gl.NEAREST, // show zoomed in data as individual pixels
      min: this._gl.LINEAR,
      auto: false,
    };

    return this._dataTextureDimensions.map(({ width, height }) => {
      return twgl.createTexture(this._gl, { width, height, ...options });
    });
  }

  _createDataTextures() {
    let { floatArray } = this._data;
    let halfFloat = floatArray.constructor.name !== 'Float32Array';
    let options = {
      type:           halfFloat ? this._gl.HALF_FLOAT : this._gl.FLOAT,
      internalFormat: halfFloat ? this._gl.R16F : this._gl.R32F,
      format: this._gl.RED,
      minMag: this._gl.NEAREST, // don't filter between data points
    };

    let offset = 0;
    floatArray = halfFloat ? new Uint16Array(floatArray.buffer): floatArray;

    return this._dataTextureDimensions.map(({ width, height }) => {
      let start = offset;
      let end = start + (width * height);
      offset = end;

      let src;
      if (end <= floatArray.length) {
        src = floatArray.subarray(start, end);
      } else {
        src = new (halfFloat ? Uint16Array : Float32Array)(end - start);
        src.set(floatArray.subarray(start, end));
      }

      return twgl.createTexture(this._gl, { src, width, height, ...options});
    });
  }

  _createColormapTexture() {
    return twgl.createTexture(this._gl, {
      src: this._colormap.lut.flat(),
      format: this._gl.RGB,
      minMag: this._gl.LINEAR,
      width: this._colormap.lut.length,
      height: 1,
    });
  }

  _createFramebuffers() {
    return {
      gridded: this._dataTextureDimensions.map(({ width, height}, i) => {
        return twgl.createFramebufferInfo(
          this._gl,
          [{ attachment: this._textures.gridded[i] }],
          width,
          height,
        );
      }),
    };
  }

  // draw a texture that represents the (gridded) data using the selected
  // colormap, domain, and scale type
  _mapDataToColors() {
    for (let i = 0; i < this._textures.data.length; i++) {
      // switch rendering destination to our framebuffer
      twgl.bindFramebufferInfo(this._gl, this._framebuffers.gridded[i]);

      glDraw(this._gl, this._programs.colormap, this._buffers.colormap, {
        u_data: this._textures.data[i],
        u_colormap: this._textures.colormap,
        u_colormapN: this._colormap.lut.length,
        u_domain: this._domain,
        u_scale: this._scale === 'log' ? 1 : 0,
        u_baseColor: this._baseColor.map((v, i) => i === 3 ? v : v / 255),
      });
    }

    // switch rendering destination back to canvas
    twgl.bindFramebufferInfo(this._gl, null);
  }
}

function getDataTextureDimensions(data, max) {
  if (data.width <= max && data.height <= max) {
    return [{ width: data.width, height: data.height }];
  }

  let pixelCount = data.width * data.height;
  let maxPixelsPerTexture = Math.pow(max, 2);
  let length = Math.floor(pixelCount / maxPixelsPerTexture);

  let lastHeight = Math.ceil((pixelCount % maxPixelsPerTexture) / max) + 1;

  return [
    ...Array(length).fill({ width: max, height: max }),
    { width: max, height: lastHeight },
  ];
}

function createBufferInfoFromTopojson(gl, data, object) {
  let mesh = topojson.mesh(data, object);
  let points = [];

  for (const line of mesh.coordinates) {
    for (let i = 0; i < line.length - 1; i++) {
      points.push(...line[i], 0, ...line[i + 1], 1);
    }
  }
  return twgl.createBufferInfoFromArrays(gl, {
    a_lonLat: { numComponents: 3, data: points },
  });
}

function createBufferInfoFromGeojson(gl, feature) {
  let points = [];
  const geometry = feature.geometry;

  if (!geometry || !geometry.coordinates) {
    return twgl.createBufferInfoFromArrays(gl, {
      a_lonLat: { numComponents: 3, data: [] },
    });
  }

  function processCoordinates(coords, isPolygon = false) {
    if (isPolygon) {
      // For polygons, process each ring
      for (const ring of coords) {
        for (let i = 0; i < ring.length - 1; i++) {
          points.push(...ring[i], 0, ...ring[i + 1], 1);
        }
      }
    } else {
      // For LineString
      for (let i = 0; i < coords.length - 1; i++) {
        points.push(...coords[i], 0, ...coords[i + 1], 1);
      }
    }
  }

  switch (geometry.type) {
    case 'LineString':
      processCoordinates(geometry.coordinates);
      break;
    case 'MultiLineString':
      for (const line of geometry.coordinates) {
        processCoordinates(line);
      }
      break;
    case 'Polygon':
      processCoordinates(geometry.coordinates, true);
      break;
    case 'MultiPolygon':
      for (const polygon of geometry.coordinates) {
        processCoordinates(polygon, true);
      }
      break;
    case 'Point':
    case 'MultiPoint':
      // Points are not drawn as lines, skip them
      break;
    default:
      console.warn(`Unsupported GeoJSON geometry type: ${geometry.type}`);
  }

  return twgl.createBufferInfoFromArrays(gl, {
    a_lonLat: { numComponents: 3, data: points },
  });
}
