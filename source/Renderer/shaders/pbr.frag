//
// This fragment shader defines a reference implementation for Physically Based Shading of
// a microfacet surface material defined by a glTF model.
//
// References:
// [1] Real Shading in Unreal Engine 4
//     http://blog.selfshadow.com/publications/s2013-shading-course/karis/s2013_pbs_epic_notes_v2.pdf
// [2] Physically Based Shading at Disney
//     http://blog.selfshadow.com/publications/s2012-shading-course/burley/s2012_pbs_disney_brdf_notes_v3.pdf
// [3] README.md - Environment Maps
//     https://github.com/KhronosGroup/glTF-WebGL-PBR/#environment-maps
// [4] "An Inexpensive BRDF Model for Physically based Rendering" by Christophe Schlick
//     https://www.cs.virginia.edu/~jdl/bib/appearance/analytic%20models/schlick94b.pdf
// [5] "KHR_materials_clearcoat"
//     https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_clearcoat

precision highp float;


#include <tonemapping.glsl>
#include <textures.glsl>
#include <functions.glsl>
#include <brdf.glsl>
#include <punctual.glsl>
#include <ibl.glsl>
#include <material_info.glsl>

#ifdef MATERIAL_IRIDESCENCE
#include <iridescence.glsl>
#endif

#if defined(MATERIAL_SCATTER) && defined(MATERIAL_VOLUME) && defined(MATERIAL_TRANSMISSION)

const int SCATTER_VOLUME_STEPS = 16;

float henyeyGreenstein(float g, float cosTheta)
{
    // Henyey-Greenstein phase function.
    // Henyey & Greenstein (1941), "Diffuse radiation in the galaxy", ApJ 93, 70.
    float gSq = g * g;
    float denom = 1.0 + gSq - 2.0 * g * cosTheta;
    return (1.0 - gSq) / (4.0 * M_PI * pow(denom, 1.5));
}

vec3 getVolumeSingleScattering(
    vec3 viewDir,
    vec3 normal,
    float ior,
    vec3 attenuationColor,
    float attenuationDistance,
    float scatterAnisotropy,
    vec3 frontWorldPos,
    float thicknessMap,
    mat4 modelMatrix
)
{
    vec3 outgoingDir = normalize(viewDir);

    // Refract the incoming view ray at the front surface. For total internal
    // reflection, fall back to the un-refracted view ray.
    vec3 refractedDir = refract(-outgoingDir, normal, 1.0 / ior);
    if (dot(refractedDir, refractedDir) < 1e-4)
    {
        refractedDir = -outgoingDir;
    }
    refractedDir = normalize(refractedDir);

    // Thin-walled: march the authored thickness map directly as a flat slab
    // (symmetric entry/exit), matching getVolumeTransmissionRay's no-cosine
    // model. The thickness is in local space, so scale it to world space.
    float modelScale = length(modelMatrix[0].xyz);
    float cosRay = 1.0;
    float chordLength = thicknessMap * modelScale;

    // Beer-Lambert attenuation coefficient. attenuationDistance == 0 means no attenuation.
    vec3 sigma_t = vec3(0.0);
    if (attenuationDistance > 0.0)
    {
        vec3 attenuation = max(attenuationColor, vec3(1e-4));
        sigma_t = max(-log(attenuation) / attenuationDistance, vec3(0.0));
    }

    vec3 sigma_s = sigma_t * multiToSingleScatter();

    float stepLength = chordLength / float(SCATTER_VOLUME_STEPS);
    vec3 scattered = vec3(0.0);

    for (int i = 1; i <= SCATTER_VOLUME_STEPS; ++i)
    {
        float t = (float(i) - 0.5) * stepLength;
        vec3 samplePos = frontWorldPos + refractedDir * t;

        vec3 inscatter = vec3(0.0);

#ifdef USE_PUNCTUAL
        for (int l = 0; l < LIGHT_COUNT; ++l)
        {
            Light light = u_Lights[l];

            vec3 pointToLight;
            if (light.type != LightType_Directional)
            {
                pointToLight = light.position - samplePos;
            }
            else
            {
                pointToLight = -light.direction;
            }

            vec3 lightIntensity = getLighIntensity(light, pointToLight);
            float lightDist = max(length(pointToLight), 1e-4);
            vec3 lightDir = -pointToLight / lightDist;
            float phase = henyeyGreenstein(scatterAnisotropy, dot(lightDir, outgoingDir));
            inscatter += lightIntensity * phase;
        }
#endif

#ifdef USE_IBL
        // Approximate the environment as isotropic incoming radiance.
        inscatter += getDiffuseLight(normal) / M_PI;
#endif

        inscatter *= sigma_s;

        // Beer-Lambert transmittance along the refracted ray and back out to
        // the camera. The scattered light exits through the front surface, so
        // its exit distance is t * cosRay.
        vec3 transmittance = exp(-sigma_t * t * (1.0 + cosRay));
        scattered += inscatter * transmittance * stepLength;
    }

    return scattered;
}

#endif


layout(location = 0) out vec4 g_finalColor;
layout(location = 1) out uint toneMapFlag;


#if DEBUG != DEBUG_NONE
// Shown by a debug view the material has no data for.
vec3 debugCheckerboard()
{
    float frequency = 0.02;
    float gray = 0.9;

    vec2 v1 = step(0.5, fract(frequency * gl_FragCoord.xy));
    vec2 v2 = step(0.5, vec2(1.0) - fract(frequency * gl_FragCoord.xy));
    return vec3(gray + v1.x * v1.y + v2.x * v2.y);
}

// Colors each node by its picking color (the ID written by the picking pass).
vec3 debugPickingColor()
{
    uint nodeId = u_PickingColor;
    return vec3(
        float((nodeId * 53u) & 255u),
        float((nodeId * 97u) & 255u),
        float((nodeId * 193u) & 255u)
    ) / 255.0;
}
#endif


void main()
{
    vec4 baseColor = getBaseColor();

#if ALPHAMODE == ALPHAMODE_OPAQUE
    baseColor.a = 1.0;
#endif
#ifdef MATERIAL_UNLIT
#if DEBUG == DEBUG_NONE
#if ALPHAMODE == ALPHAMODE_MASK
    if (baseColor.a < u_AlphaCutoff)
    {
        discard;
    }
    baseColor.a = 1.0;
#endif
#ifdef TRANSMISSION_PASS
// If used for transmission, we need to invert exposure and tone mapping, so the original color is computed in the general render pass
    g_finalColor = vec4(toneMapInverse(baseColor.rgb), baseColor.a);
    toneMapFlag = 2u;
#else
    g_finalColor = baseColor;
    toneMapFlag = 1u;
#endif
#else
    // An unlit material only defines a base color and alpha, so the other
    // material views show the missing-data checkerboard. Views of the mesh
    // itself (texture coordinates, normals, tangents) and of the node still apply.
    toneMapFlag = 0u;
    g_finalColor = vec4(debugCheckerboard(), 1.0);
#if DEBUG == DEBUG_BASE_COLOR
    g_finalColor.rgb = linearTosRGB(baseColor.rgb);
#endif
#if DEBUG == DEBUG_ALPHA
    g_finalColor.rgb = vec3(baseColor.a);
#endif
#if DEBUG == DEBUG_UV
    if (u_DebugUVSet >= 0)
    {
        g_finalColor.rgb = vec3(getTexCoord(u_DebugUVSet), 0.0);
    }
#endif
#if DEBUG == DEBUG_PICKING_COLOR
    g_finalColor.rgb = debugPickingColor();
#endif
#if DEBUG == DEBUG_NORMAL_GEOMETRY || DEBUG == DEBUG_TANGENT || DEBUG == DEBUG_TANGENT_W || DEBUG == DEBUG_BITANGENT
    NormalInfo normalInfo = getNormalInfo(normalize(u_Camera - v_Position));
#endif
#if DEBUG == DEBUG_NORMAL_GEOMETRY
    g_finalColor.rgb = (normalInfo.ng + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_TANGENT
    g_finalColor.rgb = (normalInfo.t + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_TANGENT_W
    g_finalColor.rgb = vec3((normalInfo.tangentWSign + 1.0) / 2.0);
#endif
#if DEBUG == DEBUG_BITANGENT
    g_finalColor.rgb = (normalInfo.b + 1.0) / 2.0;
#endif
#endif
// PBR Flow. This else goes all the way to the end of the file
#else
    vec3 color = vec3(0);

    vec3 v = normalize(u_Camera - v_Position);
    NormalInfo normalInfo = getNormalInfo(v);
    vec3 n = normalInfo.n;

    float NdotV = clampedDot(n, v);

    MaterialInfo materialInfo;
    materialInfo.baseColor = baseColor.rgb;
    
    // The default index of refraction of 1.5 yields a dielectric normal incidence reflectance of 0.04.
    materialInfo.ior = 1.5;
    materialInfo.f0_dielectric = vec3(0.04);
    materialInfo.specularWeight = 1.0;

    // Anything less than 2% is physically impossible and is instead considered to be shadowing. Compare to "Real-Time-Rendering" 4th editon on page 325.
    materialInfo.f90 = vec3(1.0);
    materialInfo.f90_dielectric = materialInfo.f90;

#ifdef MATERIAL_IOR
    materialInfo = getIorInfo(materialInfo);
#endif

#ifdef MATERIAL_METALLICROUGHNESS
    materialInfo = getMetallicRoughnessInfo(materialInfo);
#endif

#ifdef MATERIAL_SHEEN
    materialInfo = getSheenInfo(materialInfo);
#endif

#ifdef MATERIAL_CLEARCOAT
    materialInfo = getClearCoatInfo(materialInfo, normalInfo);
#endif

#ifdef MATERIAL_SPECULAR
    materialInfo = getSpecularInfo(materialInfo);
#endif

#ifdef MATERIAL_TRANSMISSION
    materialInfo = getTransmissionInfo(materialInfo);
#endif

#ifdef MATERIAL_VOLUME
    materialInfo = getVolumeInfo(materialInfo);
#endif

#ifdef MATERIAL_IRIDESCENCE
    materialInfo = getIridescenceInfo(materialInfo);
#endif

#ifdef MATERIAL_RETROREFLECTION
    materialInfo = getRetroreflectionInfo(materialInfo);
#endif

#ifdef MATERIAL_DIFFUSE_TRANSMISSION
    materialInfo = getDiffuseTransmissionInfo(materialInfo);
#endif

#ifdef MATERIAL_SCATTER
    materialInfo = getScatterInfo(materialInfo);
#endif

#ifdef MATERIAL_ANISOTROPY
    materialInfo = getAnisotropyInfo(materialInfo, normalInfo);
#endif

    materialInfo.perceptualRoughness = clamp(materialInfo.perceptualRoughness, 0.0, 1.0);
    materialInfo.metallic = clamp(materialInfo.metallic, 0.0, 1.0);

    // Roughness is authored as perceptual roughness; as is convention,
    // convert to material roughness by squaring the perceptual roughness.
    materialInfo.alphaRoughness = materialInfo.perceptualRoughness * materialInfo.perceptualRoughness;


    // LIGHTING
    vec3 f_specular_dielectric = vec3(0.0);
    vec3 f_specular_metal = vec3(0.0);
    vec3 f_diffuse = vec3(0.0);
    vec3 f_dielectric_brdf_ibl = vec3(0.0);
    vec3 f_metal_brdf_ibl = vec3(0.0);
    vec3 f_emissive = vec3(0.0);
    vec3 clearcoat_brdf = vec3(0.0);
    vec3 f_sheen = vec3(0.0);
    vec3 f_specular_transmission = vec3(0.0);
    vec3 f_diffuse_transmission = vec3(0.0);

    // Transmitted light is tinted where it enters the volume and again where it leaves
    // through the back face: by the base color for specular transmission and by the
    // diffuse transmission color for diffuse transmission.
    vec3 exitBaseColor = vec3(1.0);
    vec3 exitDiffuseTransmissionColor = vec3(1.0);
#ifdef TRANSMISSION_BACKFACE
    if (materialInfo.thickness > 0.0)
    {
#ifdef MATERIAL_TRANSMISSION
        vec3 exitPosition = v_Position + getVolumeTransmissionRay(n, v, materialInfo.thickness, materialInfo.ior, u_ModelMatrix);
        exitBaseColor = getBackfaceColor(u_TransmissionBackfaceBaseColorSampler, v_Position, exitPosition);
#endif
#ifdef MATERIAL_DIFFUSE_TRANSMISSION
        // Diffuse transmission does not refract, so the light leaves straight behind.
        exitDiffuseTransmissionColor = getBackfaceColor(u_TransmissionBackfaceDiffuseTransmissionSampler, v_Position, v_Position);
#endif
    }
#endif

    float clearcoatFactor = 0.0;
    vec3 clearcoatFresnel = vec3(0);

    float albedoSheenScaling = 1.0;
    float diffuseTransmissionThickness = 1.0;
    vec3 diffuseTransmissionIBL = vec3(0.0);

#ifdef MATERIAL_IRIDESCENCE
    vec3 iridescenceFresnel_dielectric = evalIridescence(1.0, materialInfo.iridescenceIor, NdotV, materialInfo.iridescenceThickness, materialInfo.f0_dielectric);
    vec3 iridescenceFresnel_metallic = evalIridescence(1.0, materialInfo.iridescenceIor, NdotV, materialInfo.iridescenceThickness, baseColor.rgb);

    if (materialInfo.iridescenceThickness == 0.0) {
        materialInfo.iridescenceFactor = 0.0;
    }
#endif

#ifdef MATERIAL_RETROREFLECTION
    // Reflection of v about n (MRM model). Other extensions that modify the metallic/dielectric
    // BRDF's specular direction or Fresnel color (anisotropy, iridescence) are re-applied below
    // using v_retro, so the retroreflective lobe stays consistent with those extensions instead
    // of silently reverting to the isotropic, non-iridescent base BRDF.
    vec3 v_retro = normalize(reflect(-v, n));
#endif

#ifdef MATERIAL_DIFFUSE_TRANSMISSION
#ifdef MATERIAL_VOLUME
    diffuseTransmissionThickness = materialInfo.thickness *
        (length(vec3(u_ModelMatrix[0].xyz)) + length(vec3(u_ModelMatrix[1].xyz)) + length(vec3(u_ModelMatrix[2].xyz))) / 3.0;
#endif
#endif

#ifdef MATERIAL_SCATTER
    // Used for weighting absorption and scattering
    vec3 singleScatter = multiToSingleScatter();
#endif

#ifdef MATERIAL_CLEARCOAT
    clearcoatFactor = materialInfo.clearcoatFactor;
    clearcoatFresnel = F_Schlick(materialInfo.clearcoatF0, materialInfo.clearcoatF90, clampedDot(materialInfo.clearcoatNormal, v));
#endif

    // Calculate lighting contribution from image based lighting source (IBL)

#if defined(USE_IBL) || defined(MATERIAL_TRANSMISSION)

    f_diffuse = getDiffuseLight(n) * baseColor.rgb ;

#ifdef MATERIAL_DIFFUSE_TRANSMISSION
    diffuseTransmissionIBL = getDiffuseLight(-n) * materialInfo.diffuseTransmissionColorFactor * exitDiffuseTransmissionColor;
#ifdef MATERIAL_VOLUME
        diffuseTransmissionIBL = applyVolumeAttenuation(diffuseTransmissionIBL, diffuseTransmissionThickness, materialInfo.attenuationColor, materialInfo.attenuationDistance);
#endif
#ifdef MATERIAL_SCATTER
    diffuseTransmissionIBL *= (1.0 - singleScatter);
#endif
    f_diffuse = mix(f_diffuse, diffuseTransmissionIBL, materialInfo.diffuseTransmissionFactor);
#endif


#if defined(MATERIAL_TRANSMISSION)
    f_specular_transmission = getIBLVolumeRefraction(
        n, v,
        materialInfo.perceptualRoughness,
        baseColor.rgb, v_Position, u_ModelMatrix, u_ViewMatrix, u_ProjectionMatrix,
        materialInfo.ior, materialInfo.thickness, materialInfo.attenuationColor, materialInfo.attenuationDistance, materialInfo.dispersion);
    f_specular_transmission *= exitBaseColor;

#ifdef MATERIAL_SCATTER
    if (materialInfo.thickness <= 0.0) {
        float forwardFraction = (1.0 + materialInfo.scatterAnisotropy) * 0.5;
        float backwardFraction = (1.0 - materialInfo.scatterAnisotropy) * 0.5;
        vec3 scatterBTDF = getDiffuseLight(-n) * materialInfo.multiscatterColor * forwardFraction;
        vec3 scatterBRDF = getDiffuseLight(n) * materialInfo.multiscatterColor * backwardFraction;
        vec3 scatterLobe = scatterBTDF + scatterBRDF;
        f_specular_transmission = mix(f_specular_transmission, scatterLobe, materialInfo.scatterStrength);
    }
#endif

    f_diffuse = mix(f_diffuse, f_specular_transmission, materialInfo.transmissionFactor);
#endif

#ifdef MATERIAL_ANISOTROPY
    f_specular_metal = getIBLRadianceAnisotropy(n, v, materialInfo.perceptualRoughness, materialInfo.anisotropyStrength, materialInfo.anisotropicB);
    f_specular_dielectric = f_specular_metal;
#else
    f_specular_metal = getIBLRadianceGGX(n, v, materialInfo.perceptualRoughness);
    f_specular_dielectric = f_specular_metal;
#endif

    // Calculate fresnel mix for IBL  

    vec3 f_metal_fresnel_ibl = getIBLGGXFresnel(n, v, materialInfo.perceptualRoughness, baseColor.rgb, 1.0);
    f_metal_brdf_ibl = f_metal_fresnel_ibl * f_specular_metal;
 
    vec3 f_dielectric_fresnel_ibl = getIBLGGXFresnel(n, v, materialInfo.perceptualRoughness, materialInfo.f0_dielectric, materialInfo.specularWeight);
    f_dielectric_brdf_ibl = mix(f_diffuse, f_specular_dielectric,  f_dielectric_fresnel_ibl);

#ifdef MATERIAL_IRIDESCENCE
    f_metal_brdf_ibl = mix(f_metal_brdf_ibl, f_specular_metal * iridescenceFresnel_metallic, materialInfo.iridescenceFactor);
    f_dielectric_brdf_ibl = mix(f_dielectric_brdf_ibl, rgb_mix(f_diffuse, f_specular_dielectric, iridescenceFresnel_dielectric), materialInfo.iridescenceFactor);
#endif

#ifdef MATERIAL_RETROREFLECTION
    // Retroreflective variant of the metallic and dielectric BRDFs (MRM model): the specular
    // lobe's view direction is substituted with v_retro. The Fresnel mix weight is unchanged
    // because NdotV is invariant under the v -> v_retro substitution. Anisotropy's bent-normal
    // reflection and iridescence's Fresnel tint are re-applied with v_retro so they compose
    // correctly with retroreflection instead of being silently dropped from the retro lobe.
#ifdef MATERIAL_ANISOTROPY
    vec3 f_specular_retro = getIBLRadianceAnisotropy(n, v_retro, materialInfo.perceptualRoughness, materialInfo.anisotropyStrength, materialInfo.anisotropicB);
#else
    vec3 f_specular_retro = getIBLRadianceGGX(n, v_retro, materialInfo.perceptualRoughness);
#endif
    vec3 f_metal_brdf_retro = f_metal_fresnel_ibl * f_specular_retro;
    vec3 f_dielectric_brdf_retro = mix(f_diffuse, f_specular_retro, f_dielectric_fresnel_ibl);

#ifdef MATERIAL_IRIDESCENCE
    f_metal_brdf_retro = mix(f_metal_brdf_retro, f_specular_retro * iridescenceFresnel_metallic, materialInfo.iridescenceFactor);
    f_dielectric_brdf_retro = mix(f_dielectric_brdf_retro, rgb_mix(f_diffuse, f_specular_retro, iridescenceFresnel_dielectric), materialInfo.iridescenceFactor);
#endif

    f_metal_brdf_ibl = mix(f_metal_brdf_ibl, f_metal_brdf_retro, materialInfo.retroreflectionFactor);
    f_dielectric_brdf_ibl = mix(f_dielectric_brdf_ibl, f_dielectric_brdf_retro, materialInfo.retroreflectionFactor);
#endif


#ifdef MATERIAL_CLEARCOAT
    clearcoat_brdf = getIBLRadianceGGX(materialInfo.clearcoatNormal, v, materialInfo.clearcoatRoughness);
#endif

#ifdef MATERIAL_SHEEN
    f_sheen = getIBLRadianceCharlie(n, v, materialInfo.sheenRoughnessFactor, materialInfo.sheenColorFactor);
    albedoSheenScaling = 1.0 - max3(materialInfo.sheenColorFactor) * albedoSheenScalingLUT(NdotV, materialInfo.sheenRoughnessFactor);
#endif

    color = mix(f_dielectric_brdf_ibl, f_metal_brdf_ibl, materialInfo.metallic);
    color = f_sheen + color * albedoSheenScaling;
    color = mix(color, clearcoat_brdf, clearcoatFactor * clearcoatFresnel);

#ifdef HAS_OCCLUSION_MAP
    float ao = 1.0;
    ao = texture(u_OcclusionSampler,  getOcclusionUV()).r;
    color = color * (1.0 + u_OcclusionStrength * (ao - 1.0)); 
#endif

#endif //end USE_IBL

    f_diffuse = vec3(0.0);
    f_specular_dielectric = vec3(0.0);
    f_specular_metal = vec3(0.0);
    vec3 f_dielectric_brdf = vec3(0.0);
    vec3 f_metal_brdf = vec3(0.0);

#ifdef USE_PUNCTUAL
    for (int i = 0; i < LIGHT_COUNT; ++i)
    {
        Light light = u_Lights[i];

        vec3 pointToLight;
        if (light.type != LightType_Directional)
        {
            pointToLight = light.position - v_Position;
        }
        else
        {
            pointToLight = -light.direction;
        }

        // BSTF
        vec3 l = normalize(pointToLight);   // Direction from surface point to light
        // When the light is directly behind the surface (l == -v) the halfway vector
        // degenerates to zero, and normalizing it yields NaN which blackens the pixel.
        // Fall back to the normal, whose exact value is irrelevant here because the
        // front-face contribution is zero at NdotL == 0 anyway.
        vec3 h = l + v;
        float hLen = length(h);
        h = hLen > 1e-5 ? h / hLen : n;
        float NdotL = clampedDot(n, l);
        float NdotH = clampedDot(n, h);
        float VdotH = clampedDot(v, h);

        vec3 dielectric_fresnel = F_Schlick(materialInfo.f0_dielectric * materialInfo.specularWeight, materialInfo.f90_dielectric, VdotH);
        vec3 metal_fresnel = F_Schlick(baseColor.rgb, vec3(1.0), VdotH);
        
        vec3 lightIntensity = getLighIntensity(light, pointToLight);
        
        vec3 l_diffuse = lightIntensity * NdotL * BRDF_lambertian(baseColor.rgb);
        vec3 l_specular_dielectric = vec3(0.0);
        vec3 l_specular_metal = vec3(0.0);
        vec3 l_dielectric_brdf = vec3(0.0);
        vec3 l_metal_brdf = vec3(0.0);
        vec3 l_clearcoat_brdf = vec3(0.0);
        vec3 l_sheen = vec3(0.0);
        float l_albedoSheenScaling = 1.0;
        vec3 l_diffuse_btdf = vec3(0.0);
        vec3 l_transmission = vec3(0.0);


        
#ifdef MATERIAL_DIFFUSE_TRANSMISSION
        l_diffuse = l_diffuse * (1.0 - materialInfo.diffuseTransmissionFactor);
        if (dot(n, l) < 0.0) {
            float diffuseNdotL = clampedDot(-n, l);
            l_diffuse_btdf = lightIntensity * diffuseNdotL * BRDF_lambertian(materialInfo.diffuseTransmissionColorFactor * exitDiffuseTransmissionColor);

#ifdef MATERIAL_VOLUME
            l_diffuse_btdf = applyVolumeAttenuation(l_diffuse_btdf, diffuseTransmissionThickness, materialInfo.attenuationColor, materialInfo.attenuationDistance);
#endif
#ifdef MATERIAL_SCATTER
            l_diffuse_btdf *= (1.0 - singleScatter);
#endif
        }
#endif // MATERIAL_DIFFUSE_TRANSMISSION

        // BTDF (Bidirectional Transmittance Distribution Function)
#ifdef MATERIAL_TRANSMISSION
        // If the light ray travels through the geometry, use the point it exits the geometry again.
        // That will change the angle to the light source, if the material refracts the light ray.
        vec3 transmissionRay = getVolumeTransmissionRay(n, v, materialInfo.thickness, materialInfo.ior, u_ModelMatrix);
        pointToLight -= transmissionRay;
        l = normalize(pointToLight);

        vec3 transmittedLight = lightIntensity * getPunctualRadianceTransmission(n, v, l, materialInfo.alphaRoughness, baseColor.rgb * exitBaseColor, materialInfo.ior);

#ifdef MATERIAL_VOLUME
        transmittedLight = applyVolumeAttenuation(transmittedLight, length(transmissionRay), materialInfo.attenuationColor, materialInfo.attenuationDistance);
#endif

#ifdef MATERIAL_SCATTER
        if (materialInfo.thickness <= 0.0) {
            float forwardFraction = (1.0 + materialInfo.scatterAnisotropy) * 0.5;
            float backwardFraction = (1.0 - materialInfo.scatterAnisotropy) * 0.5;
            vec3 scatterLobe = vec3(0.0);
            if (dot(n, l) < 0.0) {
                float scatterNdotL = clampedDot(-n, l);
                scatterLobe = lightIntensity * scatterNdotL * BRDF_lambertian(materialInfo.multiscatterColor) * forwardFraction;
            } else {
                scatterLobe = lightIntensity * NdotL * BRDF_lambertian(materialInfo.multiscatterColor) * backwardFraction;
            }
            transmittedLight = mix(transmittedLight, scatterLobe, materialInfo.scatterStrength);
        }
#endif

        l_diffuse *= (1.0 - materialInfo.transmissionFactor);
        l_transmission = transmittedLight;
#endif

        // Calculation of analytical light
        // https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#acknowledgments AppendixB
        vec3 intensity = getLighIntensity(light, pointToLight);

#ifdef MATERIAL_ANISOTROPY
        l_specular_metal = intensity * NdotL * BRDF_specularGGXAnisotropy(materialInfo.alphaRoughness, materialInfo.anisotropyStrength, n, v, l, h, materialInfo.anisotropicT, materialInfo.anisotropicB);
        l_specular_dielectric = l_specular_metal;
#else
        l_specular_metal = intensity * NdotL * BRDF_specularGGX(materialInfo.alphaRoughness, NdotL, NdotV, NdotH);
        l_specular_dielectric = l_specular_metal;
#endif

        l_metal_brdf = metal_fresnel * l_specular_metal;
        l_dielectric_brdf = mix(l_diffuse, l_specular_dielectric, dielectric_fresnel); // Do we need to handle vec3 fresnel here?

#ifdef MATERIAL_IRIDESCENCE
        l_metal_brdf = mix(l_metal_brdf, l_specular_metal * iridescenceFresnel_metallic, materialInfo.iridescenceFactor);
        l_dielectric_brdf = mix(l_dielectric_brdf, rgb_mix(l_diffuse, l_specular_dielectric, iridescenceFresnel_dielectric), materialInfo.iridescenceFactor);
#endif

#ifdef MATERIAL_RETROREFLECTION
        // NdotV_retro == NdotV, so only the half vector (and thus NdotH/VdotH) needs
        // recomputing for the retroreflective specular lobe. Anisotropy and iridescence are
        // re-applied with v_retro/h_retro so they compose correctly with retroreflection
        // instead of being silently dropped from the retro lobe.
        vec3 h_retro = normalize(l + v_retro);
        float NdotH_retro = clampedDot(n, h_retro);
        float VdotH_retro = clampedDot(v_retro, h_retro);

        vec3 dielectric_fresnel_retro = F_Schlick(materialInfo.f0_dielectric * materialInfo.specularWeight, materialInfo.f90_dielectric, VdotH_retro);
        vec3 metal_fresnel_retro = F_Schlick(baseColor.rgb, vec3(1.0), VdotH_retro);

#ifdef MATERIAL_ANISOTROPY
        vec3 l_specular_retro = intensity * NdotL * BRDF_specularGGXAnisotropy(materialInfo.alphaRoughness, materialInfo.anisotropyStrength, n, v_retro, l, h_retro, materialInfo.anisotropicT, materialInfo.anisotropicB);
#else
        vec3 l_specular_retro = intensity * NdotL * BRDF_specularGGX(materialInfo.alphaRoughness, NdotL, NdotV, NdotH_retro);
#endif
        vec3 l_metal_brdf_retro = metal_fresnel_retro * l_specular_retro;
        vec3 l_dielectric_brdf_retro = mix(l_diffuse, l_specular_retro, dielectric_fresnel_retro);

#ifdef MATERIAL_IRIDESCENCE
        l_metal_brdf_retro = mix(l_metal_brdf_retro, l_specular_retro * iridescenceFresnel_metallic, materialInfo.iridescenceFactor);
        l_dielectric_brdf_retro = mix(l_dielectric_brdf_retro, rgb_mix(l_diffuse, l_specular_retro, iridescenceFresnel_dielectric), materialInfo.iridescenceFactor);
#endif

        l_metal_brdf = mix(l_metal_brdf, l_metal_brdf_retro, materialInfo.retroreflectionFactor);
        l_dielectric_brdf = mix(l_dielectric_brdf, l_dielectric_brdf_retro, materialInfo.retroreflectionFactor);
#endif

#ifdef MATERIAL_CLEARCOAT
        l_clearcoat_brdf = intensity * getPunctualRadianceClearCoat(materialInfo.clearcoatNormal, v, l, h, materialInfo.clearcoatRoughness);
#endif

#ifdef MATERIAL_SHEEN
        l_sheen = intensity * getPunctualRadianceSheen(materialInfo.sheenColorFactor, materialInfo.sheenRoughnessFactor, NdotL, NdotV, NdotH);
        l_albedoSheenScaling = min(1.0 - max3(materialInfo.sheenColorFactor) * albedoSheenScalingLUT(NdotV, materialInfo.sheenRoughnessFactor),
            1.0 - max3(materialInfo.sheenColorFactor) * albedoSheenScalingLUT(NdotL, materialInfo.sheenRoughnessFactor));
#endif
        
#if defined(MATERIAL_DIFFUSE_TRANSMISSION) || defined(MATERIAL_TRANSMISSION)
        // Transmitted light exits through the front face, so it is gated by the
        // front-face transmittance at the view angle, not by the reflection Fresnel.
        // The reflection Fresnel approaches 1 for a light directly behind the
        // surface (VdotH ~ 0), which would otherwise erase the transmission.
        vec3 transmittance = 1.0 - F_Schlick(materialInfo.f0_dielectric * materialInfo.specularWeight, materialInfo.f90_dielectric, NdotV);
#endif
#ifdef MATERIAL_DIFFUSE_TRANSMISSION
        // Specular transmission (KHR_materials_transmission) overrides diffuse
        // transmission when both are present.
        float diffuseTransmissionScale = materialInfo.diffuseTransmissionFactor;
#ifdef MATERIAL_TRANSMISSION
        diffuseTransmissionScale *= 1.0 - materialInfo.transmissionFactor;
#endif
        l_dielectric_brdf += l_diffuse_btdf * diffuseTransmissionScale * transmittance;
#endif
#ifdef MATERIAL_TRANSMISSION
        l_dielectric_brdf += l_transmission * materialInfo.transmissionFactor * transmittance;
#endif

        vec3 l_color = mix(l_dielectric_brdf, l_metal_brdf, materialInfo.metallic);
        l_color = l_sheen + l_color * l_albedoSheenScaling;
        l_color = mix(l_color, l_clearcoat_brdf, clearcoatFactor * clearcoatFresnel);
        color += l_color;
    }
#endif // USE_PUNCTUAL

#if defined(MATERIAL_SCATTER) && defined(MATERIAL_VOLUME) && defined(MATERIAL_TRANSMISSION)
    if (materialInfo.scatterStrength > 0.0 && materialInfo.thickness > 0.0) {
        // Single-scattering ray march along the refracted ray through the
        // volume (Henyey-Greenstein phase + Beer-Lambert attenuation).
        vec3 singleScattering = getVolumeSingleScattering(
            v,
            n,
            materialInfo.ior,
            materialInfo.attenuationColor,
            materialInfo.attenuationDistance,
            materialInfo.scatterAnisotropy,
            v_Position,
            materialInfo.thickness,
            u_ModelMatrix
        );

        // Diffuse multiple scattering. Christensen & Burley (2015),
        // "Approximate Reflectance Profiles for Efficient Subsurface Scattering".
        vec3 diffuseScattering = getSubsurfaceScattering(
            v_Position,
            u_ProjectionMatrix,
            materialInfo.attenuationDistance,
            u_ScatterFramebufferSampler,
            materialInfo.multiscatterColor,
            singleScatter
        );

        vec3 l_color = singleScattering + diffuseScattering;

        float iridescenceMask = 1.0;
#ifdef MATERIAL_IRIDESCENCE
        iridescenceMask = 1.0 - materialInfo.iridescenceFactor;
#endif
        color += l_color * (1.0 - materialInfo.metallic) * (1.0 - clearcoatFactor * clearcoatFresnel) * iridescenceMask * materialInfo.transmissionFactor;
    }
#endif

    f_emissive = u_EmissiveFactor;
#ifdef MATERIAL_EMISSIVE_STRENGTH
    f_emissive *= u_EmissiveStrength;
#endif
#ifdef HAS_EMISSIVE_MAP
    f_emissive *= texture(u_EmissiveSampler, getEmissiveUV()).rgb;
#endif

#if defined(NOT_TRIANGLE) && !defined(HAS_NORMAL_VEC3)
    //Points or Lines with no NORMAL attribute SHOULD be rendered without lighting and instead use the sum of the base color value and the emissive value.
    color = f_emissive + baseColor.rgb;
#else
    color = f_emissive * (1.0 - clearcoatFactor * clearcoatFresnel) + color;
#endif

#if DEBUG == DEBUG_NONE

#if ALPHAMODE == ALPHAMODE_MASK
    // Late discard to avoid sampling artifacts. See https://github.com/KhronosGroup/glTF-Sample-Viewer/issues/267
    if (baseColor.a < u_AlphaCutoff)
    {
        discard;
    }
    baseColor.a = 1.0;
#endif


    g_finalColor = vec4(color.rgb, baseColor.a);
    toneMapFlag = 2u;


#else
    // In case of missing data for a debug view, render a checkerboard.
    toneMapFlag = 0u;
    g_finalColor = vec4(debugCheckerboard(), 1.0);
#endif

    // Debug views:

    // Generic:
#if DEBUG == DEBUG_UV
    // -1 when this primitive does not carry the chosen set, which leaves the checkerboard
    // showing rather than silently displaying a different set.
    if (u_DebugUVSet >= 0)
    {
        g_finalColor.rgb = vec3(getTexCoord(u_DebugUVSet), 0.0);
    }
#endif
#if DEBUG == DEBUG_NORMAL_TEXTURE && defined(HAS_NORMAL_MAP)
    g_finalColor.rgb = (normalInfo.ntex + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_NORMAL_SHADING
    g_finalColor.rgb = (n + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_NORMAL_GEOMETRY
    g_finalColor.rgb = (normalInfo.ng + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_TANGENT
    g_finalColor.rgb = (normalInfo.t + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_TANGENT_W
    g_finalColor.rgb = vec3((normalInfo.tangentWSign + 1.0) / 2.0);
#endif
#if DEBUG == DEBUG_BITANGENT
    g_finalColor.rgb = (normalInfo.b + 1.0) / 2.0;
#endif
#if DEBUG == DEBUG_ALPHA
    g_finalColor.rgb = vec3(baseColor.a);
#endif
#if DEBUG == DEBUG_OCCLUSION && defined(HAS_OCCLUSION_MAP)
    g_finalColor.rgb = vec3(ao);
#endif
#if DEBUG == DEBUG_EMISSIVE
    g_finalColor.rgb = linearTosRGB(f_emissive);
#endif
#ifdef MATERIAL_EMISSIVE_STRENGTH
#if DEBUG == DEBUG_EMISSIVE_STRENGTH
    // Emissive strength spans 1 to 1000+, so show it on a log2 scale mapped to [0, 1].
    g_finalColor.rgb = vec3(clamp(log2(u_EmissiveStrength), 0.0, 10.0) / 10.0);
#endif
#endif
#if DEBUG == DEBUG_PICKING_COLOR
    g_finalColor.rgb = debugPickingColor();
#endif


#if DEBUG == DEBUG_METALLIC
    g_finalColor.rgb = vec3(materialInfo.metallic);
#endif
#if DEBUG == DEBUG_ROUGHNESS
    g_finalColor.rgb = vec3(materialInfo.perceptualRoughness);
#endif
#if DEBUG == DEBUG_BASE_COLOR
    g_finalColor.rgb = linearTosRGB(materialInfo.baseColor);
#endif

    // Clearcoat:
#ifdef MATERIAL_CLEARCOAT
#if DEBUG == DEBUG_CLEARCOAT_FACTOR
    g_finalColor.rgb = vec3(materialInfo.clearcoatFactor);
#endif
#if DEBUG == DEBUG_CLEARCOAT_ROUGHNESS
    g_finalColor.rgb = vec3(materialInfo.clearcoatRoughness);
#endif
#if DEBUG == DEBUG_CLEARCOAT_NORMAL
    g_finalColor.rgb = (materialInfo.clearcoatNormal + vec3(1)) / 2.0;
#endif
#endif

    // Sheen:
#ifdef MATERIAL_SHEEN
#if DEBUG == DEBUG_SHEEN_COLOR
    g_finalColor.rgb = materialInfo.sheenColorFactor;
#endif
#if DEBUG == DEBUG_SHEEN_ROUGHNESS
    g_finalColor.rgb = vec3(materialInfo.sheenRoughnessFactor);
#endif
#endif

    // Specular:
#ifdef MATERIAL_SPECULAR
#if DEBUG == DEBUG_SPECULAR_FACTOR
    g_finalColor.rgb = vec3(materialInfo.specularWeight);
#endif

#if DEBUG == DEBUG_SPECULAR_COLOR
vec3 specularTexture = vec3(1.0);
#ifdef HAS_SPECULAR_COLOR_MAP
    specularTexture.rgb = texture(u_SpecularColorSampler, getSpecularColorUV()).rgb;
#endif
    g_finalColor.rgb = u_KHR_materials_specular_specularColorFactor * specularTexture.rgb;
#endif
#endif

    // Transmission, Volume, IOR, Dispersion:
#ifdef MATERIAL_TRANSMISSION
#if DEBUG == DEBUG_TRANSMISSION_FACTOR
    g_finalColor.rgb = vec3(materialInfo.transmissionFactor);
#endif
#endif
#ifdef MATERIAL_VOLUME
#if DEBUG == DEBUG_VOLUME_THICKNESS
    g_finalColor.rgb = vec3(materialInfo.thickness / u_ThicknessFactor);
#endif
#if DEBUG == DEBUG_VOLUME_ATTENUATION_DISTANCE
    g_finalColor.rgb = vec3(clamp(u_AttenuationDistance, 0.0, 1.0));
#endif
#if DEBUG == DEBUG_VOLUME_ATTENUATION_COLOR
    g_finalColor.rgb = u_AttenuationColor;
#endif
#endif
#ifdef MATERIAL_IOR
#if DEBUG == DEBUG_IOR
    // Index of refraction: map the common dielectric range [1.0, 3.0] to [0, 1].
    g_finalColor.rgb = vec3(clamp((u_Ior - 1.0) / 2.0, 0.0, 1.0));
#endif
#endif
#ifdef MATERIAL_DISPERSION
#if DEBUG == DEBUG_DISPERSION
    g_finalColor.rgb = vec3(clamp(u_Dispersion, 0.0, 1.0));
#endif
#endif

    // Iridescence:
#ifdef MATERIAL_IRIDESCENCE
#if DEBUG == DEBUG_IRIDESCENCE_FACTOR
    g_finalColor.rgb = vec3(materialInfo.iridescenceFactor);
#endif
#if DEBUG == DEBUG_IRIDESCENCE_THICKNESS
    g_finalColor.rgb = vec3(materialInfo.iridescenceThickness / 1200.0);
#endif
#if DEBUG == DEBUG_IRIDESCENCE_IOR
    g_finalColor.rgb = vec3(clamp((materialInfo.iridescenceIor - 1.0) / 2.0, 0.0, 1.0));
#endif
#endif

    // Retroreflection:
#ifdef MATERIAL_RETROREFLECTION
#if DEBUG == DEBUG_RETROREFLECTION_FACTOR
    g_finalColor.rgb = vec3(materialInfo.retroreflectionFactor);
#endif
#endif

    // Anisotropy:
#ifdef MATERIAL_ANISOTROPY
#if DEBUG == DEBUG_ANISOTROPIC_STRENGTH
    g_finalColor.rgb = vec3(materialInfo.anisotropyStrength);
#endif
#if DEBUG == DEBUG_ANISOTROPIC_DIRECTION
    vec2 direction = vec2(1.0, 0.0);
#ifdef HAS_ANISOTROPY_MAP
    direction = texture(u_AnisotropySampler, getAnisotropyUV()).xy;
    direction = direction * 2.0 - vec2(1.0); // [0, 1] -> [-1, 1]
#endif
    vec2 directionRotation = u_Anisotropy.xy; // cos(theta), sin(theta)
    mat2 rotationMatrix = mat2(directionRotation.x, directionRotation.y, -directionRotation.y, directionRotation.x);
    direction = (direction + vec2(1.0)) * 0.5; // [-1, 1] -> [0, 1]

    g_finalColor.rgb = vec3(direction, 0.0);
#endif
#endif

    // Diffuse Transmission:
#ifdef MATERIAL_DIFFUSE_TRANSMISSION
#if DEBUG == DEBUG_DIFFUSE_TRANSMISSION_FACTOR
    g_finalColor.rgb = linearTosRGB(vec3(materialInfo.diffuseTransmissionFactor));
#endif
#if DEBUG == DEBUG_DIFFUSE_TRANSMISSION_COLOR_FACTOR
    g_finalColor.rgb = linearTosRGB(materialInfo.diffuseTransmissionColorFactor);
#endif
#endif

#ifdef MATERIAL_SCATTER
#if DEBUG == DEBUG_SCATTER_MULTI_SCATTER_COLOR
    g_finalColor.rgb = getMultiScatterColor();
#endif
#if DEBUG == DEBUG_SCATTER_STRENGTH
    g_finalColor.rgb = vec3(getScatterStrength());
#endif
#if DEBUG == DEBUG_SCATTER_ANISOTROPY
    // Anisotropy is in [-1, 1]; remap to [0, 1] so backward scattering reads
    // dark and forward scattering reads bright.
    g_finalColor.rgb = vec3(u_ScatterAnisotropy * 0.5 + 0.5);
#endif
#endif
#endif

#ifdef WIREFRAME_BRIGHTEN
    g_finalColor.rgb = mix(g_finalColor.rgb, vec3(1.0), WIREFRAME_BRIGHTEN);
#endif
}
