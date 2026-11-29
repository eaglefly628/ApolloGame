export function lowerVisibleSoleEdges(contact) {
  const dispose = contact.shoes.map(sole => {
    const visual = sole.clone(false);
    visual.name = sole.name + '-visual-edge';
    visual.geometry = sole.geometry.clone();
    const positions = visual.geometry.getAttribute('position');
    const normals = visual.geometry.getAttribute('normal');
    visual.geometry.computeBoundingBox();
    const bottom = visual.geometry.boundingBox.min.y;
    const bevel = .0081, inset = .0075, shoulder = .020;
    for (let i = 0; i < positions.count; i++) {
      const height = positions.getY(i) - bottom;
      if (height <= 0 || height >= shoulder) continue;
      const lowerBevel = height <= bevel;
      const offset = inset * (lowerBevel ? height / bevel : (shoulder - height) / (shoulder - bevel));
      positions.setY(i, positions.getY(i) - offset);
      const slope = lowerBevel ? 1 - inset / bevel : 1 + inset / (shoulder - bevel);
      const x = normals.getX(i), y = normals.getY(i) / slope, z = normals.getZ(i);
      const length = Math.hypot(x, y, z);
      normals.setXYZ(i, x / length, y / length, z / length);
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    visual.geometry.computeBoundingSphere();
    // Keep the original mesh for IK and the inspector. A sibling stays out of its bounds.
    const visible = sole.visible;
    sole.visible = false;
    sole.parent.add(visual);
    return () => {
      sole.visible = visible;
      visual.removeFromParent();
      visual.geometry.dispose();
    };
  });
  return () => dispose.forEach(restore => restore());
}
