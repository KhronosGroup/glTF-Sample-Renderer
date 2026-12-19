#ifdef USE_CLIPPING
#extension GL_ANGLE_clip_cull_distance : require
#endif

#include <animation.glsl>


uniform mat4 u_ViewProjectionMatrix;
uniform mat4 u_ModelMatrix;
uniform mat4 u_NormalMatrix;

#ifdef USE_WIREFRAME
// Pulls the wireframe overlay towards the viewer so it draws in front of the surface it
// describes instead of z-fighting with it.
uniform float u_DepthBias;
#endif

#ifdef USE_CLIPPING
// Six half spaces forming a cuboid, each pointing at the part that is kept.
uniform vec4 u_ClippingPlanes[6];
#endif


in vec3 a_position;
out vec3 v_Position;

#ifdef HAS_NORMAL_VEC3
in vec3 a_normal;
#endif

#ifdef HAS_NORMAL_VEC3
#ifdef HAS_TANGENT_VEC4
in vec4 a_tangent;
out mat3 v_TBN;
#else
out vec3 v_Normal;
#endif
#endif

#if DEBUG_VERT == DEBUG_VERT_TANGENT_W
out float v_TangentWSign;
#endif

// GLSL ES 3.00 forbids arrays of vertex inputs, so the attributes are named one by one
// even though the varyings they feed are an array. An asset supplying more sets than are
// declared here fails to compile rather than silently sampling the wrong set.
#if TEXCOORD_SET_COUNT > 4
#error Declare more a_texcoord attributes to match MAX_TEXCOORD_SLOTS
#endif

#if TEXCOORD_SET_COUNT > 0
in vec2 a_texcoord_0;
#endif
#if TEXCOORD_SET_COUNT > 1
in vec2 a_texcoord_1;
#endif
#if TEXCOORD_SET_COUNT > 2
in vec2 a_texcoord_2;
#endif
#if TEXCOORD_SET_COUNT > 3
in vec2 a_texcoord_3;
#endif

out vec2 v_texcoord[TEXCOORD_ARRAY_SIZE];

#ifdef HAS_COLOR_0_VEC3
in vec3 a_color_0;
out vec3 v_Color;
#endif

#ifdef HAS_COLOR_0_VEC4
in vec4 a_color_0;
out vec4 v_Color;
#endif

#ifdef USE_INSTANCING
in mat4 a_instance_model_matrix;
#endif

#ifdef HAS_VERT_NORMAL_UV_TRANSFORM
uniform mat3 u_vertNormalUVTransform;
#endif

vec4 getPosition()
{
    vec4 pos = vec4(a_position, 1.0);

#ifdef USE_MORPHING
    pos += getTargetPosition(gl_VertexID);
#endif

#ifdef USE_SKINNING
    pos = getSkinningMatrix() * pos;
#endif

    return pos;
}


#ifdef HAS_NORMAL_VEC3
vec3 getNormal()
{
    vec3 normal = a_normal;

#ifdef USE_MORPHING
    normal += getTargetNormal(gl_VertexID);
#endif

#ifdef USE_SKINNING
    normal = mat3(getSkinningNormalMatrix()) * normal;
#endif

    return normalize(normal);
}
#endif

#ifdef HAS_NORMAL_VEC3
#ifdef HAS_TANGENT_VEC4
vec3 getTangent()
{
    vec3 tangent = a_tangent.xyz;

#ifdef USE_MORPHING
    tangent += getTargetTangent(gl_VertexID);
#endif

#ifdef USE_SKINNING
    tangent = mat3(getSkinningMatrix()) * tangent;
#endif

    return normalize(tangent);
}
#endif
#endif


void main()
{
    gl_PointSize = 1.0f;
#ifdef USE_INSTANCING
    mat4 modelMatrix = a_instance_model_matrix;
    mat4 normalMatrix = transpose(inverse(modelMatrix));
#else
    mat4 modelMatrix = u_ModelMatrix;
    mat4 normalMatrix = u_NormalMatrix;
#endif

#ifdef USE_SKINNING
    vec4 pos = getPosition();
#else
    vec4 pos = modelMatrix * getPosition();
#endif
    v_Position = vec3(pos.xyz) / pos.w;

#if DEBUG_VERT == DEBUG_VERT_TANGENT_W
    v_TangentWSign = 1.0f;
#endif

#ifdef HAS_NORMAL_VEC3
#ifdef HAS_TANGENT_VEC4
    vec3 tangent = getTangent();
    vec3 normalW = normalize(vec3(normalMatrix * vec4(getNormal(), 0.0)));
    vec3 tangentW = vec3(modelMatrix * vec4(tangent, 0.0));
    vec3 bitangentW = cross(normalW, tangentW) * a_tangent.w;
#if DEBUG_VERT == DEBUG_VERT_TANGENT_W
    v_TangentWSign = a_tangent.w;
#endif
#ifdef HAS_VERT_NORMAL_UV_TRANSFORM
    // The normal map's axes follow the transformed UVs, so turn the tangent within the
    // surface by the inverse of the UV transform's linear part. Only its direction matters,
    // so dividing by the determinant reduces to its sign; mirrored UVs flip the bitangent.
    // The bitangent points along -dP/dv, which flips the sign of the off-diagonal term.
    mat2 uvLinear = mat2(u_vertNormalUVTransform);
    float uvDeterminant = determinant(uvLinear);
    if (uvDeterminant != 0.0) {
        float uvSign = sign(uvDeterminant);
        tangentW = uvSign * (uvLinear[1][1] * normalize(tangentW) + uvLinear[0][1] * normalize(bitangentW));
        bitangentW = cross(normalW, tangentW) * a_tangent.w * uvSign;
    }
#endif

    bitangentW = normalize(bitangentW);
    tangentW = normalize(tangentW);

    v_TBN = mat3(tangentW, bitangentW, normalW);
#else
    v_Normal = normalize(vec3(normalMatrix * vec4(getNormal(), 0.0)));
#endif
#endif

    for (int i = 0; i < TEXCOORD_ARRAY_SIZE; ++i)
    {
        v_texcoord[i] = vec2(0.0, 0.0);
    }

#if TEXCOORD_SET_COUNT > 0
    v_texcoord[0] = a_texcoord_0;
#endif
#if TEXCOORD_SET_COUNT > 1
    v_texcoord[1] = a_texcoord_1;
#endif
#if TEXCOORD_SET_COUNT > 2
    v_texcoord[2] = a_texcoord_2;
#endif
#if TEXCOORD_SET_COUNT > 3
    v_texcoord[3] = a_texcoord_3;
#endif

// Each slot is spelled out for the same reason as the attributes above: the offset of a
// slot's targets is a macro, so it cannot be looked up by a loop variable. The array
// bound is checked too, because a morph target may name a set the primitive itself does
// not carry, which has no slot to displace.
#ifdef USE_MORPHING
#if defined(HAS_MORPH_TARGET_TEXCOORD_0) && TEXCOORD_ARRAY_SIZE > 0
    v_texcoord[0] += getTargetTexCoord(gl_VertexID, MORPH_TARGET_TEXCOORD_0_OFFSET);
#endif
#if defined(HAS_MORPH_TARGET_TEXCOORD_1) && TEXCOORD_ARRAY_SIZE > 1
    v_texcoord[1] += getTargetTexCoord(gl_VertexID, MORPH_TARGET_TEXCOORD_1_OFFSET);
#endif
#if defined(HAS_MORPH_TARGET_TEXCOORD_2) && TEXCOORD_ARRAY_SIZE > 2
    v_texcoord[2] += getTargetTexCoord(gl_VertexID, MORPH_TARGET_TEXCOORD_2_OFFSET);
#endif
#if defined(HAS_MORPH_TARGET_TEXCOORD_3) && TEXCOORD_ARRAY_SIZE > 3
    v_texcoord[3] += getTargetTexCoord(gl_VertexID, MORPH_TARGET_TEXCOORD_3_OFFSET);
#endif
#endif


#if defined(HAS_COLOR_0_VEC3) 
    v_Color = a_color_0;
#if defined(USE_MORPHING)
    v_Color = clamp(v_Color + getTargetColor0(gl_VertexID).xyz, 0.0f, 1.0f);
#endif
#endif

#if defined(HAS_COLOR_0_VEC4) 
    v_Color = a_color_0;
#if defined(USE_MORPHING)
    v_Color = clamp(v_Color + getTargetColor0(gl_VertexID), 0.0f, 1.0f);
#endif
#endif

#ifdef USE_CLIPPING
    vec4 clipPosition = vec4(v_Position, 1.0);
    gl_ClipDistance[0] = dot(clipPosition, u_ClippingPlanes[0]);
    gl_ClipDistance[1] = dot(clipPosition, u_ClippingPlanes[1]);
    gl_ClipDistance[2] = dot(clipPosition, u_ClippingPlanes[2]);
    gl_ClipDistance[3] = dot(clipPosition, u_ClippingPlanes[3]);
    gl_ClipDistance[4] = dot(clipPosition, u_ClippingPlanes[4]);
    gl_ClipDistance[5] = dot(clipPosition, u_ClippingPlanes[5]);
#endif

    vec4 projectedPosition = u_ViewProjectionMatrix * pos;
#ifdef USE_WIREFRAME
    // The wireframe is rasterised from the same vertices as the shaded surface, so its
    // depth matches exactly and z-fights with it. Polygon offset is not available for
    // line primitives in WebGL2 (POLYGON_OFFSET_LINE_WEBGL is WebGL1-only) and is
    // unreliable on some drivers, so bias in clip space instead.
    projectedPosition.z -= u_DepthBias * projectedPosition.w;
#endif
    gl_Position = projectedPosition;
}
