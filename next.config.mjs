const nextConfig = {
  images: { unoptimized: true },
  // serverActions stays under experimental in Next 15.5: the top level
  // serverActions key only exists in a later release. This build warns
  // "Unrecognized key(s) in object: 'serverActions'" and silently drops the
  // body limit if it is moved up, and that limit is what lets the admin tool
  // post a resized photo.
  experimental: { serverActions: { bodySizeLimit: "12mb" } }
};

export default nextConfig;
