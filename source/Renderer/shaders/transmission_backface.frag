// Writes the colors of the back faces of transmissive volumes. Light transmitted through
// a volume is tinted where it enters (the front face) and again where it leaves (the back
// face); the front faces read these targets to apply the second tint.

precision highp float;

#include <textures.glsl>
#include <functions.glsl>
#include <brdf.glsl>
#include <punctual.glsl>
#include <ibl.glsl>
#include <material_info.glsl>


// Premultiplied by coverage, so that cleared pixels (no back face) can read as white.
layout(location = 0) out vec4 g_BaseColor;
layout(location = 1) out vec4 g_DiffuseTransmissionColor;


void main()
{
    g_BaseColor = vec4(getBaseColor().rgb, 1.0);

    vec3 diffuseTransmissionColor = vec3(1.0);
#ifdef MATERIAL_DIFFUSE_TRANSMISSION
    MaterialInfo materialInfo;
    materialInfo = getDiffuseTransmissionInfo(materialInfo);
    diffuseTransmissionColor = materialInfo.diffuseTransmissionColorFactor;
#endif
    g_DiffuseTransmissionColor = vec4(diffuseTransmissionColor, 1.0);
}
