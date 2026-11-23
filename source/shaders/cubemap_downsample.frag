precision highp float;

uniform samplerCube u_cubemap;
uniform int u_currentFace;
uniform int u_sourceLevel;
uniform float u_sourceSize;

in vec2 texCoord;
out vec4 fragmentColor;

// Matches panorama_to_cubemap.frag so the cubemap is read back with the same
// face/uv convention it was written with.
vec3 uvToXYZ(int face, vec2 uv)
{
    if(face == 0)
        return vec3(1.0, uv.y, -uv.x);
    else if(face == 1)
        return vec3(-1.0, uv.y, uv.x);
    else if(face == 2)
        return vec3(uv.x, -1.0, uv.y);
    else if(face == 3)
        return vec3(uv.x, 1.0, -uv.y);
    else if(face == 4)
        return vec3(uv.x, uv.y, 1.0);
    else
        return vec3(-uv.x, uv.y, -1.0);
}

void main()
{
    vec2 uv = texCoord * 2.0 - 1.0;
    float step = 1.0 / u_sourceSize;

    // Box-filter the 2x2 source texels this destination texel covers.
    vec4 color =
        textureLod(u_cubemap, normalize(uvToXYZ(u_currentFace, uv + vec2(-step, -step))), float(u_sourceLevel)) +
        textureLod(u_cubemap, normalize(uvToXYZ(u_currentFace, uv + vec2( step, -step))), float(u_sourceLevel)) +
        textureLod(u_cubemap, normalize(uvToXYZ(u_currentFace, uv + vec2(-step,  step))), float(u_sourceLevel)) +
        textureLod(u_cubemap, normalize(uvToXYZ(u_currentFace, uv + vec2( step,  step))), float(u_sourceLevel));

    fragmentColor = color * 0.25;
    fragmentColor.a = 1.0;
}
