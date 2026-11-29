import shutil
# restore clean post.js from the NEON VICE original, then re-apply all patches
shutil.copy('/home/hatch/workspace/games/neon-vice/effects/post.js', 'src/post.js')
s = open('src/post.js').read()

# 1) setDof toggle (v2 patch #1)
old = "      getQuality: function () { return qualityName; }"
new = ("      getQuality: function () { return qualityName; },\n"
       "      setDof: function (on) { compMat.uniforms.uDofStrength.value = on ? q.dof : 0; },\n"
       "      setSsao: function (on) { compMat.uniforms.uSsao.value = on ? 0.55 : 0; }")
assert old in s; s = s.replace(old, new)

# 2) gentler DoF ranges + strengths (v2 patch #2)
s = s.replace("  float cocFar = smoothstep(uFocus + 12.0, uFocus + 60.0, linearDepth);",
              "  float cocFar = smoothstep(uFocus + 40.0, uFocus + 160.0, linearDepth);")
s = s.replace("  float cocNear = 1.0 - smoothstep(uFocus - 4.0, uFocus - 1.0, linearDepth);",
              "  float cocNear = 1.0 - smoothstep(2.0, 6.0, linearDepth);")
s = s.replace("veryhigh: { bloom: 0.9, dof: 1.0, grain: 0.035 }", "veryhigh: { bloom: 0.9, dof: 0.8, grain: 0.035 }")
s = s.replace("high: { bloom: 0.7, dof: 0.8, grain: 0.03 }", "high: { bloom: 0.7, dof: 0.5, grain: 0.03 }")

# 3) SSAO attempt (v2 patch #3): uniforms
old_u = "    'uniform float uSaturation;',\n    'uniform vec3 uWarmTint;',"
new_u = ("    'uniform float uSaturation;',\n    'uniform vec3 uWarmTint;',\n"
         "    'uniform float uSsao;',\n    'uniform vec2 uTexel;',")
assert old_u in s; s = s.replace(old_u, new_u)

# 3b) SSAO term in main(): build the JS string-array lines in Python, then join
glsl = [
    "  // SSAO attempt (cheap, 4 taps): darken where depth neighbours are closer.",
    "  float ssao = 1.0;",
    "  if (uSsao > 0.0) {",
    "    vec2 o = uTexel * 4.0;",
    "    float occ = 0.0;",
    "    float zn;",
    "    zn = -depthToViewZ(texture2D(tDepth, vUv + vec2( o.x,  o.y)).x);",
    "    if (zn < linearDepth - 0.15) occ += 1.0 - clamp((linearDepth - zn) / 3.0, 0.0, 1.0);",
    "    zn = -depthToViewZ(texture2D(tDepth, vUv + vec2(-o.x,  o.y)).x);",
    "    if (zn < linearDepth - 0.15) occ += 1.0 - clamp((linearDepth - zn) / 3.0, 0.0, 1.0);",
    "    zn = -depthToViewZ(texture2D(tDepth, vUv + vec2( o.x, -o.y)).x);",
    "    if (zn < linearDepth - 0.15) occ += 1.0 - clamp((linearDepth - zn) / 3.0, 0.0, 1.0);",
    "    zn = -depthToViewZ(texture2D(tDepth, vUv + vec2(-o.x, -o.y)).x);",
    "    if (zn < linearDepth - 0.15) occ += 1.0 - clamp((linearDepth - zn) / 3.0, 0.0, 1.0);",
    "    ssao = 1.0 - uSsao * (occ * 0.25) * 0.45;",
    "  }",
    "  vec3 col = mix(sharp, texture2D(tDof, vUv).rgb, coc) * ssao;",
]
js_block = "\n".join("    '" + line + "'," for line in glsl)
old_main = "    '  vec3 col = mix(sharp, texture2D(tDof, vUv).rgb, coc);',"
assert old_main in s; s = s.replace(old_main, js_block)

# 3c) compMat uniforms + texel size on resize
old_comp = "        uSaturation: { value: 1.08 },\n        uWarmTint: { value: new THREE.Vector3(1.06, 1.0, 0.92) }"
new_comp = ("        uSaturation: { value: 1.08 },\n        uWarmTint: { value: new THREE.Vector3(1.06, 1.0, 0.92) },\n"
            "        uSsao: { value: 0 },\n        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }")
assert old_comp in s; s = s.replace(old_comp, new_comp)
old_rs = "      brightMat.uniforms.uTexel.value.set(1 / w, 1 / h);"
new_rs = "      compMat.uniforms.uTexel.value.set(1 / w, 1 / h);\n      brightMat.uniforms.uTexel.value.set(1 / w, 1 / h);"
assert old_rs in s; s = s.replace(old_rs, new_rs)

open('src/post.js', 'w').write(s)
print("post.js patched OK (setDof + setSsao + DoF ranges + SSAO term)")
