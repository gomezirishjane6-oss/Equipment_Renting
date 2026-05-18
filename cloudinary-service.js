/**
 * Cloudinary Service Module
 * Handles all image uploads via Cloudinary API
 */

class CloudinaryService {
  constructor() {
    this.cloudName = CLOUDINARY_CONFIG.cloudName;
    this.uploadPreset = CLOUDINARY_CONFIG.uploadPreset;
    this.uploadUrl = `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`;
  }

  /**
   * Upload single image to Cloudinary
   * @param {File} file - Image file to upload
   * @param {Object} options - Additional options
   * @returns {Promise}
   */
  async uploadImage(file, options = {}) {
    try {
      // Validate file
      if (!file) {
        return { success: false, error: 'No file provided' };
      }

      // Check file size (2MB limit)
      if (file.size > APP_CONFIG.upload.maxImageSize) {
        return { 
          success: false, 
          error: `File size exceeds maximum of ${APP_CONFIG.upload.maxImageSize / 1048576}MB` 
        };
      }

      // Check file type
      const extension = file.name.split('.').pop().toLowerCase();
      if (!APP_CONFIG.upload.allowedImageTypes.includes(extension)) {
        return {
          success: false,
          error: `File type not allowed. Allowed types: ${APP_CONFIG.upload.allowedImageTypes.join(', ')}`
        };
      }

      // Create FormData
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', this.uploadPreset);
      
      // Add optional tags
      if (options.folder) {
        formData.append('folder', `equiprent/${options.folder}`);
      }
      if (options.tags) {
        formData.append('tags', options.tags.join(','));
      }
      if (options.resourceType) {
        formData.append('resource_type', options.resourceType);
      }

      // Upload to Cloudinary
      const response = await fetch(this.uploadUrl, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error(`Upload failed with status ${response.status}`);
      }

      const result = await response.json();

      return {
        success: true,
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        size: result.bytes,
        format: result.format,
        cloudinaryId: result.public_id
      };
    } catch (error) {
      console.error('Cloudinary upload error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Upload multiple images
   * @param {FileList} files - Multiple files to upload
   * @param {Object} options - Options
   * @returns {Promise}
   */
  async uploadMultiple(files, options = {}) {
    try {
      const uploads = Array.from(files).map(file => this.uploadImage(file, options));
      const results = await Promise.all(uploads);
      
      const successful = results.filter(r => r.success);
      const failed = results.filter(r => !r.success);

      return {
        success: failed.length === 0,
        uploaded: successful,
        failed: failed,
        message: `Uploaded ${successful.length} of ${files.length} images`
      };
    } catch (error) {
      console.error('Multiple upload error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Delete image from Cloudinary
   * @param {string} publicId - Cloudinary public ID
   * @returns {Promise}
   */
  async deleteImage(publicId) {
    try {
      // Note: Deletion requires authentication token from server
      // For now, just mark as deleted on client
      return { success: true, message: 'Image deletion requires backend' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get image transformation URL
   * @param {string} publicId - Cloudinary public ID
   * @param {Object} transformations - Transformation options
   * @returns {string}
   */
  getTransformationUrl(publicId, transformations = {}) {
    const baseUrl = `https://res.cloudinary.com/${this.cloudName}/image/upload`;
    
    let transformString = '';
    if (transformations.width) {
      transformString += `w_${transformations.width}`;
    }
    if (transformations.height) {
      transformString += transformString ? ',' : '';
      transformString += `h_${transformations.height}`;
    }
    if (transformations.crop) {
      transformString += transformString ? ',' : '';
      transformString += `c_${transformations.crop}`;
    }
    if (transformations.quality) {
      transformString += transformString ? ',' : '';
      transformString += `q_${transformations.quality}`;
    }

    return transformString 
      ? `${baseUrl}/${transformString}/${publicId}` 
      : `${baseUrl}/${publicId}`;
  }

  /**
   * Create thumbnail
   * @param {string} publicId - Cloudinary public ID
   * @returns {string}
   */
  getThumbnail(publicId) {
    return this.getTransformationUrl(publicId, {
      width: 300,
      height: 300,
      crop: 'fill',
      quality: 80
    });
  }

  /**
   * Create optimized display image
   * @param {string} publicId - Cloudinary public ID
   * @returns {string}
   */
  getDisplayImage(publicId) {
    return this.getTransformationUrl(publicId, {
      width: 1000,
      crop: 'fill',
      quality: 85
    });
  }

  /**
   * Create profile photo thumbnail
   * @param {string} publicId - Cloudinary public ID
   * @returns {string}
   */
  getProfileThumbnail(publicId) {
    return this.getTransformationUrl(publicId, {
      width: 150,
      height: 150,
      crop: 'thumb',
      gravity: 'face',
      quality: 90
    });
  }
}

// Create singleton instance
const cloudinaryService = new CloudinaryService();
