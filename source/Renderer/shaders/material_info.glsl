// Metallic Roughness
uniform float u_MetallicFactor;
uniform float u_RoughnessFactor;
uniform vec4 u_BaseColorFactor;

// Sheen
uniform float u_SheenRoughnessFactor;
uniform vec3 u_SheenColorFactor;

// Clearcoat
uniform float u_ClearcoatFactor;
uniform float u_ClearcoatRoughnessFactor;

// Specular
uniform vec3 u_KHR_materials_specular_specularColorFactor;
uniform float u_KHR_materials_specular_specularFactor;

// Transmission
uniform float u_TransmissionFactor;

// Volume
uniform float u_ThicknessFactor;
uniform vec3 u_AttenuationColor;
uniform float u_AttenuationDistance;

// Iridescence
uniform float u_IridescenceFactor;
uniform float u_IridescenceIor;
uniform float u_IridescenceThicknessMinimum;
uniform float u_IridescenceThicknessMaximum;

// Retroreflection
uniform float u_RetroreflectionFactor;

// Diffuse Transmission
uniform float u_DiffuseTransmissionFactor;
uniform vec3 u_DiffuseTransmissionColorFactor;

// Emissive Strength
uniform float u_EmissiveStrength;

// IOR
uniform float u_Ior;

// Anisotropy
uniform vec3 u_Anisotropy;

// Dispersion
uniform float u_Dispersion;

// Alpha mode
uniform float u_AlphaCutoff;

// The camera position (w = 1), or for an orthographic camera the constant direction
// towards the viewer (w = 0). See gltfCamera.getViewPoint().
uniform vec4 u_Camera;

uniform uint u_PickingColor;

#ifdef MATERIAL_TRANSMISSION
uniform ivec2 u_ScreenSize;
#endif

uniform mat4 u_ModelMatrix;
uniform mat4 u_ViewMatrix;
uniform mat4 u_ProjectionMatrix;

#if DEBUG == DEBUG_TANGENT_W
in float v_TangentWSign;
#endif


// Direction from a surface point to the viewer, which is the same everywhere for
// an orthographic camera.
vec3 getViewDirection(vec3 position)
{
    return normalize(u_Camera.xyz - position * u_Camera.w);
}


struct MaterialInfo
{
    float ior;
    float perceptualRoughness;      // roughness value, as authored by the model creator (input to shader)
    vec3 f0_dielectric;

    float alphaRoughness;           // roughness mapped to a more linear change in the roughness (proposed by [2])

    float fresnel_w;

    vec3 f90;                       // reflectance color at grazing angle
    vec3 f90_dielectric;
    float metallic;

    vec3 baseColor;

    float sheenRoughnessFactor;
    vec3 sheenColorFactor;

    vec3 clearcoatF0;
    vec3 clearcoatF90;
    float clearcoatFactor;
    vec3 clearcoatNormal;
    float clearcoatRoughness;

    // KHR_materials_specular 
    float specularWeight; // product of specularFactor and specularTexture.a

    float transmissionFactor;

    float thickness;
    vec3 attenuationColor;
    float attenuationDistance;

    // KHR_materials_iridescence
    float iridescenceFactor;
    float iridescenceIor;
    float iridescenceThickness;

    // KHR_materials_retroreflection
    float retroreflectionFactor;

    float diffuseTransmissionFactor;
    vec3 diffuseTransmissionColorFactor;

    // KHR_materials_scatter
    float scatterStrength;
    vec3 multiscatterColor;
    float scatterAnisotropy;

    // KHR_materials_anisotropy
    vec3 anisotropicT;
    vec3 anisotropicB;
    float anisotropyStrength;

    // KHR_materials_dispersion
    float dispersion;
};


// Tangent frame around ng for meshes without tangents, from the directions of
// dP/du and dP/dv. glTF's v axis runs down the image while normal maps store +y up
// it, so the bitangent follows -dP/dv; mirrored UVs flip it. When the UVs give no
// usable tangent, any frame around ng is as good as another.
void getDerivativeTangentFrame(vec3 ng, vec3 dPdu, vec3 dPdv, out vec3 t, out vec3 b)
{
    t = dPdu - ng * dot(ng, dPdu);
    if (dot(t, t) <= 1e-6 * dot(dPdu, dPdu)) {
        t = cross(ng, abs(ng.x) < 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0));
    }
    t = normalize(t);
    b = cross(ng, t);
    if (dot(b, dPdv) > 0.0) {
        b = -b;
    }
}

// Directions of dP/du and dP/dv from screen-space derivatives. Their lengths keep their
// ratio but not their scale, since dividing by the determinant of the UV derivatives is
// reduced to taking its sign.
void getUVDirections(vec2 uv, out vec3 dPdu, out vec3 dPdv)
{
    vec2 uv_dx = dFdx(uv);
    vec2 uv_dy = dFdy(uv);
    vec3 pos_dx = dFdx(v_Position);
    vec3 pos_dy = dFdy(v_Position);
    float uvSign = sign(uv_dx.s * uv_dy.t - uv_dy.s * uv_dx.t);
    dPdu = (uv_dy.t * pos_dx - uv_dx.t * pos_dy) * uvSign;
    dPdv = (uv_dx.s * pos_dy - uv_dy.s * pos_dx) * uvSign;
}

// Tangent frame for decoding a normal map sampled at uv. The tangent attribute belongs to
// tangentUV; uvDiffers tells whether the two can differ, through KHR_texture_transform or
// another UV set. It must not vary between pixels.
mat3 getTangentFrame(vec2 uv, vec2 tangentUV, bool uvDiffers)
{
    mat3 tbn;

#if defined(HAS_NORMAL_VEC3) && defined(HAS_TANGENT_VEC4)
    // MikkTSpace, which glTF prescribes for tangents, requires normal maps to be
    // decoded with the interpolated basis as it is, without normalizing each vector:
    // normalize(ntex.x * T + ntex.y * B + ntex.z * N). Baking tools encode against
    // exactly that, and normalizing the vectors separately skews the result wherever
    // vertex normals diverge across a face, such as on smooth-shaded edges.
    tbn = v_TBN;
    bool isMirrored = false;

#ifndef NOT_TRIANGLE
    if (uvDiffers) {
        // Within the triangle, T stands for the direction of tangentUV's dP/du and B for
        // the one perpendicular to it, towards -dP/dv. Turn T to uv's dP/du by measuring
        // that along both.
        vec3 dPdu, dPdv, tangentDPdu, tangentDPdv;
        getUVDirections(uv, dPdu, dPdv);
        getUVDirections(tangentUV, tangentDPdu, tangentDPdv);
        // Normalize before multiplying further, as the products underflow on small models.
        if (dot(dPdu, dPdu) > 0.0 && dot(tangentDPdu, tangentDPdu) > 0.0) {
            vec3 uDirection = normalize(dPdu);
            vec3 along = normalize(tangentDPdu);
            vec3 perpendicular = normalize(along * dot(along, tangentDPdv) - tangentDPdv);
            tbn[0] = dot(uDirection, along) * v_TBN[0] + dot(uDirection, perpendicular) * v_TBN[1];
            vec3 surfaceNormal = cross(perpendicular, along);
            isMirrored = dot(cross(uDirection, normalize(dPdv)), surfaceNormal) < 0.0;
        }
    }
#endif

    // MikkTSpace leaves open whether the bitangent is computed per vertex or per pixel,
    // but baker and renderer must agree. Compute it per pixel, as Blender does. The
    // interpolated per-vertex bitangent only supplies the handedness, which mirrored
    // UVs flip.
    tbn[1] = cross(tbn[2], tbn[0]);
    if ((dot(cross(v_TBN[2], v_TBN[0]), v_TBN[1]) < 0.0) != isMirrored) {
        tbn[1] = -tbn[1];
    }
#else
    vec3 dPdu, dPdv;
    getUVDirections(uv, dPdu, dPdv);

    // Normals are either present as vertex attributes or approximated.
#ifdef HAS_NORMAL_VEC3
    tbn[2] = normalize(v_Normal);
#else
    tbn[2] = normalize(cross(dFdx(v_Position), dFdy(v_Position)));
#endif
    getDerivativeTangentFrame(tbn[2], dPdu, dPdv, tbn[0], tbn[1]);
#endif

#ifndef NOT_TRIANGLE
    // For a back-facing surface, the tangential basis vectors are negated.
    if (gl_FrontFacing == false)
    {
        tbn *= -1.0;
    }
#endif

    return tbn;
}

// Get normal, tangent and bitangent vectors.
NormalInfo getNormalInfo(vec3 v)
{
    vec2 UV = getNormalUV();
#ifdef HAS_NORMAL_UV_TRANSFORM
    const bool uvDiffers = true;
#else
    const bool uvDiffers = false;
#endif
    mat3 tbn = getTangentFrame(UV, getTexCoord(u_NormalUVSet), uvDiffers);
    vec3 ng = normalize(tbn[2]);

    // Compute normals:
    NormalInfo info;
    info.ng = ng;
#ifdef HAS_NORMAL_MAP
    info.ntex = texture(u_NormalSampler, UV).rgb * 2.0 - vec3(1.0);
    info.ntex *= vec3(u_NormalScale, u_NormalScale, 1.0);
    info.ntex = normalize(info.ntex);
    info.n = normalize(tbn * info.ntex);
#else
    info.n = ng;
#endif
    info.t = normalize(tbn[0]);
    info.b = normalize(tbn[1]);

#if DEBUG == DEBUG_TANGENT_W
    // only run this if debug channel is enabled
    info.tangentWSign = v_TangentWSign;
#endif
    return info;
}


#ifdef MATERIAL_CLEARCOAT
vec3 getClearcoatNormal(NormalInfo normalInfo)
{
#ifdef HAS_CLEARCOAT_NORMAL_MAP
    vec2 UV = getClearcoatNormalUV();
    int tangentUVSet = u_ClearcoatNormalUVSet;
    bool uvDiffers = false;
#if defined(HAS_GENERATED_TANGENTS) && defined(HAS_NORMAL_MAP)
    // Generated tangents follow the base normal map, which may use another UV set.
    // Tangents from the file define the tangent space of both maps.
    tangentUVSet = u_NormalUVSet;
    uvDiffers = tangentUVSet != u_ClearcoatNormalUVSet;
#endif
#ifdef HAS_CLEARCOATNORMAL_UV_TRANSFORM
    uvDiffers = true;
#endif
    mat3 tbn = getTangentFrame(UV, getTexCoord(tangentUVSet), uvDiffers);
    vec3 n = texture(u_ClearcoatNormalSampler, UV).rgb * 2.0 - vec3(1.0);
    n *= vec3(u_ClearcoatNormalScale, u_ClearcoatNormalScale, 1.0);
    n = normalize(tbn * normalize(n));
    return n;
#else
    return normalInfo.ng;
#endif
}
#endif


vec4 getBaseColor()
{
    vec4 baseColor = u_BaseColorFactor;

#if defined(HAS_BASE_COLOR_MAP)
    baseColor *= texture(u_BaseColorSampler, getBaseColorUV());
#endif

    return baseColor * getVertexColor();
}


#ifdef MATERIAL_METALLICROUGHNESS
MaterialInfo getMetallicRoughnessInfo(MaterialInfo info)
{
    info.metallic = u_MetallicFactor;
    info.perceptualRoughness = u_RoughnessFactor;

#ifdef HAS_METALLIC_ROUGHNESS_MAP
    // Roughness is stored in the 'g' channel, metallic is stored in the 'b' channel.
    // This layout intentionally reserves the 'r' channel for (optional) occlusion map data
    vec4 mrSample = texture(u_MetallicRoughnessSampler, getMetallicRoughnessUV());
    info.perceptualRoughness *= mrSample.g;
    info.metallic *= mrSample.b;
#endif

    return info;
}
#endif


#ifdef MATERIAL_SHEEN
MaterialInfo getSheenInfo(MaterialInfo info)
{
    info.sheenColorFactor = u_SheenColorFactor;
    info.sheenRoughnessFactor = u_SheenRoughnessFactor;

#ifdef HAS_SHEEN_COLOR_MAP
    vec4 sheenColorSample = texture(u_SheenColorSampler, getSheenColorUV());
    info.sheenColorFactor *= sheenColorSample.rgb;
#endif

#ifdef HAS_SHEEN_ROUGHNESS_MAP
    vec4 sheenRoughnessSample = texture(u_SheenRoughnessSampler, getSheenRoughnessUV());
    info.sheenRoughnessFactor *= sheenRoughnessSample.a;
#endif
    return info;
}
#endif


#ifdef MATERIAL_SPECULAR
MaterialInfo getSpecularInfo(MaterialInfo info)
{   
    vec4 specularTexture = vec4(1.0);
#ifdef HAS_SPECULAR_MAP
    specularTexture.a = texture(u_SpecularSampler, getSpecularUV()).a;
#endif
#ifdef HAS_SPECULAR_COLOR_MAP
    specularTexture.rgb = texture(u_SpecularColorSampler, getSpecularColorUV()).rgb;
#endif

    info.f0_dielectric = min(info.f0_dielectric * u_KHR_materials_specular_specularColorFactor * specularTexture.rgb, vec3(1.0));
    info.specularWeight = u_KHR_materials_specular_specularFactor * specularTexture.a;
    info.f90_dielectric = vec3(info.specularWeight);
    return info;
}
#endif


#ifdef MATERIAL_TRANSMISSION
MaterialInfo getTransmissionInfo(MaterialInfo info)
{
    info.transmissionFactor = u_TransmissionFactor;

#ifdef HAS_TRANSMISSION_MAP
    vec4 transmissionSample = texture(u_TransmissionSampler, getTransmissionUV());
    info.transmissionFactor *= transmissionSample.r;
#endif

#ifdef MATERIAL_DISPERSION
    info.dispersion = u_Dispersion;
#else
    info.dispersion = 0.0;
#endif
    return info;
}
#endif

#ifdef MATERIAL_VOLUME
MaterialInfo getVolumeInfo(MaterialInfo info)
{
    info.thickness = u_ThicknessFactor;
    info.attenuationColor = u_AttenuationColor;
    info.attenuationDistance = u_AttenuationDistance;

#ifdef HAS_THICKNESS_MAP
    vec4 thicknessSample = texture(u_ThicknessSampler, getThicknessUV());
    info.thickness *= thicknessSample.g;
#endif
    return info;
}
#endif


#ifdef MATERIAL_IRIDESCENCE
MaterialInfo getIridescenceInfo(MaterialInfo info)
{
    info.iridescenceFactor = u_IridescenceFactor;
    info.iridescenceIor = u_IridescenceIor;
    info.iridescenceThickness = u_IridescenceThicknessMaximum;

    #ifdef HAS_IRIDESCENCE_MAP
        info.iridescenceFactor *= texture(u_IridescenceSampler, getIridescenceUV()).r;
    #endif

    #ifdef HAS_IRIDESCENCE_THICKNESS_MAP
        float thicknessSampled = texture(u_IridescenceThicknessSampler, getIridescenceThicknessUV()).g;
        float thickness = mix(u_IridescenceThicknessMinimum, u_IridescenceThicknessMaximum, thicknessSampled);
        info.iridescenceThickness = thickness;
    #endif

    return info;
}
#endif


#ifdef MATERIAL_RETROREFLECTION
MaterialInfo getRetroreflectionInfo(MaterialInfo info)
{
    info.retroreflectionFactor = u_RetroreflectionFactor;

    #ifdef HAS_RETROREFLECTION_MAP
        info.retroreflectionFactor *= texture(u_RetroreflectionSampler, getRetroreflectionUV()).r;
    #endif

    return info;
}
#endif


#ifdef MATERIAL_DIFFUSE_TRANSMISSION
MaterialInfo getDiffuseTransmissionInfo(MaterialInfo info)
{
    info.diffuseTransmissionFactor = u_DiffuseTransmissionFactor;
    info.diffuseTransmissionColorFactor = u_DiffuseTransmissionColorFactor;

    #ifdef HAS_DIFFUSE_TRANSMISSION_MAP
        info.diffuseTransmissionFactor *= texture(u_DiffuseTransmissionSampler, getDiffuseTransmissionUV()).a;
    #endif

    #ifdef HAS_DIFFUSE_TRANSMISSION_COLOR_MAP
        info.diffuseTransmissionColorFactor *= texture(u_DiffuseTransmissionColorSampler, getDiffuseTransmissionColorUV()).rgb;
    #endif

    return info;
}
#endif


#ifdef MATERIAL_SCATTER
MaterialInfo getScatterInfo(MaterialInfo info)
{
    info.scatterStrength = getScatterStrength();
    info.multiscatterColor = getMultiScatterColor();
    info.scatterAnisotropy = u_ScatterAnisotropy;

#ifndef MATERIAL_VOLUME
    // Thin-walled mode has no interior volume. Force the transmission ray to
    // zero length so KHR_materials_transmission samples the background directly.
    info.thickness = 0.0;
    info.attenuationColor = vec3(1.0);
    info.attenuationDistance = 0.0;
#endif

    return info;
}
#endif


#ifdef MATERIAL_CLEARCOAT
MaterialInfo getClearCoatInfo(MaterialInfo info, NormalInfo normalInfo)
{
    info.clearcoatFactor = u_ClearcoatFactor;
    info.clearcoatRoughness = u_ClearcoatRoughnessFactor;
    info.clearcoatF0 = vec3(pow((info.ior - 1.0) / (info.ior + 1.0), 2.0));
    info.clearcoatF90 = vec3(1.0);

#ifdef HAS_CLEARCOAT_MAP
    vec4 clearcoatSample = texture(u_ClearcoatSampler, getClearcoatUV());
    info.clearcoatFactor *= clearcoatSample.r;
#endif

#ifdef HAS_CLEARCOAT_ROUGHNESS_MAP
    vec4 clearcoatSampleRoughness = texture(u_ClearcoatRoughnessSampler, getClearcoatRoughnessUV());
    info.clearcoatRoughness *= clearcoatSampleRoughness.g;
#endif

    info.clearcoatNormal = getClearcoatNormal(normalInfo);
    info.clearcoatRoughness = clamp(info.clearcoatRoughness, 0.0, 1.0);
    return info;
}
#endif


#ifdef MATERIAL_IOR
MaterialInfo getIorInfo(MaterialInfo info)
{
    info.f0_dielectric = vec3(pow(( u_Ior - 1.0) /  (u_Ior + 1.0), 2.0));
    info.ior = u_Ior;
    return info;
}
#endif

#ifdef MATERIAL_ANISOTROPY
MaterialInfo getAnisotropyInfo(MaterialInfo info, NormalInfo normalInfo)
{
    vec2 direction = vec2(1.0, 0.0);
    float strengthFactor = 1.0;
#ifdef HAS_ANISOTROPY_MAP
    vec3 anisotropySample = texture(u_AnisotropySampler, getAnisotropyUV()).xyz;
    direction = anisotropySample.xy * 2.0 - vec2(1.0);
    strengthFactor = anisotropySample.z;
#endif
    vec2 directionRotation = u_Anisotropy.xy; // cos(theta), sin(theta)
    mat2 rotationMatrix = mat2(directionRotation.x, directionRotation.y, -directionRotation.y, directionRotation.x);
    direction = rotationMatrix * direction.xy;

    info.anisotropicT = mat3(normalInfo.t, normalInfo.b, normalInfo.n) * normalize(vec3(direction, 0.0));
    info.anisotropicB = cross(normalInfo.ng, info.anisotropicT);
    info.anisotropyStrength = clamp(u_Anisotropy.z * strengthFactor, 0.0, 1.0);
    return info;
}
#endif


float albedoSheenScalingLUT(float NdotV, float sheenRoughnessFactor)
{
    return texture(u_SheenELUT, vec2(NdotV, sheenRoughnessFactor)).r;
}


#ifdef TRANSMISSION_BACKFACE
vec4 sampleBackface(sampler2D colors, vec3 worldPosition)
{
    vec4 ndc = u_ProjectionMatrix * u_ViewMatrix * vec4(worldPosition, 1.0);
    return texture(colors, ndc.xy / ndc.w * 0.5 + 0.5);
}

// Color of the back face where light leaves the volume, read at the screen position of
// the estimated exit point. The estimate comes from the thickness and can miss the mesh;
// the back face straight behind the surface point is used then. Pixels without a back
// face read as white and so do not tint.
vec3 getBackfaceColor(sampler2D colors, vec3 surfacePosition, vec3 exitPosition)
{
    vec4 color = sampleBackface(colors, exitPosition);
    if (color.a < 1.0)
    {
        color = mix(sampleBackface(colors, surfacePosition), color, color.a);
    }
    return color.rgb + (1.0 - color.a);
}
#endif
