## Classes

<dl>
<dt><a href="#GltfView">GltfView</a></dt>
<dd><p>GltfView represents a view on a gltf, e.g. in a canvas</p>
</dd>
<dt><a href="#GltfState">GltfState</a></dt>
<dd><p>GltfState containing a state for visualization in GltfView</p>
</dd>
<dt><a href="#AnimationTimer">AnimationTimer</a></dt>
<dd><p>AnimationTimer class to control animation playback.</p>
</dd>
<dt><a href="#ResourceLoader">ResourceLoader</a></dt>
<dd><p>ResourceLoader can be used to load resources for the GltfState
that are then used to display the loaded data with GltfView</p>
</dd>
<dt><a href="#UserCamera">UserCamera</a></dt>
<dd></dd>
<dt><a href="#GraphController">GraphController</a></dt>
<dd><p>A controller for managing KHR_interactivity graphs in a glTF scene.</p>
</dd>
<dt><a href="#PhysicsController">PhysicsController</a></dt>
<dd><p>Controller for managing the physics simulation of a glTF scene.</p>
</dd>
<dt><a href="#ResourceLoaderUtils">ResourceLoaderUtils</a></dt>
<dd><p>Utility class providing static helper methods for resource loading operations,
such as extracting file extensions, resolving folder paths, normalizing relative
paths, and detecting absolute URLs.</p>
</dd>
</dl>

<a name="GltfView"></a>

## GltfView
GltfView represents a view on a gltf, e.g. in a canvas

**Kind**: global class  

* [GltfView](#GltfView)
    * [new GltfView(context)](#new_GltfView_new)
    * [.createState()](#GltfView+createState) ⇒ [<code>GltfState</code>](#GltfState)
    * [.createResourceLoader([externalDracoLib], [externalKtxLib], [libPath])](#GltfView+createResourceLoader) ⇒ [<code>ResourceLoader</code>](#ResourceLoader)
    * [.renderFrame(state, width, height)](#GltfView+renderFrame)
    * [.gatherStatistics(state)](#GltfView+gatherStatistics) ⇒ <code>Object</code>

<a name="new_GltfView_new"></a>

### new GltfView(context)
GltfView representing one WebGl 2.0 context or in other words one
3D rendering of the Gltf.
You can create multiple views for example when multiple canvases should
be shown on the same webpage.


| Param | Type | Description |
| --- | --- | --- |
| context | <code>\*</code> | WebGl 2.0 context. Get it from a canvas with `canvas.getContext("webgl2")` |

<a name="GltfView+createState"></a>

### gltfView.createState() ⇒ [<code>GltfState</code>](#GltfState)
createState constructs a new GltfState for the GltfView. The resources
referenced in a gltf state can directly be stored as resources on the WebGL
context of GltfView, therefore GltfStates cannot not be shared between
GltfViews.

**Kind**: instance method of [<code>GltfView</code>](#GltfView)  
**Returns**: [<code>GltfState</code>](#GltfState) - GltfState  
<a name="GltfView+createResourceLoader"></a>

### gltfView.createResourceLoader([externalDracoLib], [externalKtxLib], [libPath]) ⇒ [<code>ResourceLoader</code>](#ResourceLoader)
createResourceLoader creates a resource loader with which glTFs and
environments can be loaded for the view

**Kind**: instance method of [<code>GltfView</code>](#GltfView)  
**Returns**: [<code>ResourceLoader</code>](#ResourceLoader) - ResourceLoader  

| Param | Type | Description |
| --- | --- | --- |
| [externalDracoLib] | <code>Object</code> | optional object of an external Draco library, e.g. from a CDN |
| [externalKtxLib] | <code>Object</code> | optional object of an external KTX library, e.g. from a CDN |
| [libPath] | <code>string</code> | optional path to the libraries. Used to define the path to the WASM files on repackaging |

<a name="GltfView+renderFrame"></a>

### gltfView.renderFrame(state, width, height)
renderFrame to the context's default frame buffer
Call this function in the javascript animation update loop for continuous rendering to a canvas

**Kind**: instance method of [<code>GltfView</code>](#GltfView)  

| Param | Type | Description |
| --- | --- | --- |
| state | <code>\*</code> | GltfState that is be used for rendering |
| width | <code>\*</code> | of the viewport |
| height | <code>\*</code> | of the viewport |

<a name="GltfView+gatherStatistics"></a>

### gltfView.gatherStatistics(state) ⇒ <code>Object</code>
gatherStatistics collects information about the GltfState such as the number of
rendered meshes or triangles

**Kind**: instance method of [<code>GltfView</code>](#GltfView)  
**Returns**: <code>Object</code> - an object containing statistics information  

| Param | Type | Description |
| --- | --- | --- |
| state | <code>\*</code> | GltfState about which the statistics should be collected |

<a name="GltfState"></a>

## GltfState
GltfState containing a state for visualization in GltfView

**Kind**: global class  

* [GltfState](#GltfState)
    * [new GltfState(view)](#new_GltfState_new)
    * _instance_
        * [.gltf](#GltfState+gltf)
        * [.environment](#GltfState+environment)
        * [.userCamera](#GltfState+userCamera)
        * [.sceneIndex](#GltfState+sceneIndex)
        * [.cameraNodeIndex](#GltfState+cameraNodeIndex)
        * [.animationIndices](#GltfState+animationIndices)
        * [.animationTimer](#GltfState+animationTimer)
        * [.variant](#GltfState+variant)
        * [.graphController](#GltfState+graphController)
        * [.selectionCallback](#GltfState+selectionCallback)
        * [.hoverCallback](#GltfState+hoverCallback)
        * [.beforeDrawCallback](#GltfState+beforeDrawCallback)
        * [.triggerSelection](#GltfState+triggerSelection)
        * [.enableHover](#GltfState+enableHover)
        * [.needsRedraw](#GltfState+needsRedraw)
        * [.renderingParameters](#GltfState+renderingParameters)
            * [.morphing](#GltfState+renderingParameters.morphing)
            * [.skinning](#GltfState+renderingParameters.skinning)
            * [.wireframe](#GltfState+renderingParameters.wireframe)
            * [.lightGizmos](#GltfState+renderingParameters.lightGizmos)
            * [.cameraGizmos](#GltfState+renderingParameters.cameraGizmos)
            * [.jointGizmos](#GltfState+renderingParameters.jointGizmos)
            * [.aabbGizmos](#GltfState+renderingParameters.aabbGizmos)
            * [.enabledExtensions](#GltfState+renderingParameters.enabledExtensions)
                * [.KHR_materials_clearcoat](#GltfState+renderingParameters.enabledExtensions.KHR_materials_clearcoat)
                * [.KHR_materials_sheen](#GltfState+renderingParameters.enabledExtensions.KHR_materials_sheen)
                * [.KHR_materials_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_transmission)
                * [.KHR_materials_volume](#GltfState+renderingParameters.enabledExtensions.KHR_materials_volume)
                * [.KHR_materials_scatter](#GltfState+renderingParameters.enabledExtensions.KHR_materials_scatter)
                * [.KHR_materials_ior](#GltfState+renderingParameters.enabledExtensions.KHR_materials_ior)
                * [.KHR_materials_specular](#GltfState+renderingParameters.enabledExtensions.KHR_materials_specular)
                * [.KHR_materials_iridescence](#GltfState+renderingParameters.enabledExtensions.KHR_materials_iridescence)
                * [.KHR_materials_diffuse_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_diffuse_transmission)
                * [.KHR_materials_anisotropy](#GltfState+renderingParameters.enabledExtensions.KHR_materials_anisotropy)
                * [.KHR_materials_dispersion](#GltfState+renderingParameters.enabledExtensions.KHR_materials_dispersion)
                * [.KHR_materials_emissive_strength](#GltfState+renderingParameters.enabledExtensions.KHR_materials_emissive_strength)
                * [.KHR_materials_retroreflection](#GltfState+renderingParameters.enabledExtensions.KHR_materials_retroreflection)
                * [.KHR_interactivity](#GltfState+renderingParameters.enabledExtensions.KHR_interactivity)
                * [.KHR_node_hoverability](#GltfState+renderingParameters.enabledExtensions.KHR_node_hoverability)
                * [.KHR_node_selectability](#GltfState+renderingParameters.enabledExtensions.KHR_node_selectability)
                * [.KHR_node_visibility](#GltfState+renderingParameters.enabledExtensions.KHR_node_visibility)
                * [.KHR_gaussian_splatting](#GltfState+renderingParameters.enabledExtensions.KHR_gaussian_splatting)
            * [.clearColor](#GltfState+renderingParameters.clearColor)
            * [.exposure](#GltfState+renderingParameters.exposure)
            * [.usePunctual](#GltfState+renderingParameters.usePunctual)
            * [.useIBL](#GltfState+renderingParameters.useIBL)
            * [.iblIntensity](#GltfState+renderingParameters.iblIntensity)
            * [.renderEnvironmentMap](#GltfState+renderingParameters.renderEnvironmentMap)
            * [.blurEnvironmentMap](#GltfState+renderingParameters.blurEnvironmentMap)
            * [.useUniformEnvironment](#GltfState+renderingParameters.useUniformEnvironment)
            * [.uniformEnvironmentColor](#GltfState+renderingParameters.uniformEnvironmentColor)
            * [.toneMap](#GltfState+renderingParameters.toneMap)
            * [.debugOutput](#GltfState+renderingParameters.debugOutput)
            * [.environmentRotation](#GltfState+renderingParameters.environmentRotation)
            * [.useDirectionalLightsWithDisabledIBL](#GltfState+renderingParameters.useDirectionalLightsWithDisabledIBL)
            * [.internalMSAA](#GltfState+renderingParameters.internalMSAA)
            * [.floatingPointFramebuffer](#GltfState+renderingParameters.floatingPointFramebuffer)
            * [.cullByBoundingVolume](#GltfState+renderingParameters.cullByBoundingVolume)
            * [.debugShapes](#GltfState+renderingParameters.debugShapes)
                * [.boundingVolumes](#GltfState+renderingParameters.debugShapes.boundingVolumes)
                * [.allShapes](#GltfState+renderingParameters.debugShapes.allShapes)
                * [.style](#GltfState+renderingParameters.debugShapes.style)
                * [.colorMode](#GltfState+renderingParameters.debugShapes.colorMode)
                * [.depthTest](#GltfState+renderingParameters.debugShapes.depthTest)
                * [.highlightNonEnclosing](#GltfState+renderingParameters.debugShapes.highlightNonEnclosing)
            * [.clipping](#GltfState+renderingParameters.clipping)
                * [.enabled](#GltfState+renderingParameters.clipping.enabled)
                * [.orientation](#GltfState+renderingParameters.clipping.orientation)
                * [.min](#GltfState+renderingParameters.clipping.min)
                * [.max](#GltfState+renderingParameters.clipping.max)
    * _static_
        * [.ToneMaps](#GltfState.ToneMaps)
            * [.KHR_PBR_NEUTRAL](#GltfState.ToneMaps.KHR_PBR_NEUTRAL)
            * [.ACES_HILL_EXPOSURE_BOOST](#GltfState.ToneMaps.ACES_HILL_EXPOSURE_BOOST)
            * [.ACES_NARKOWICZ](#GltfState.ToneMaps.ACES_NARKOWICZ)
            * [.ACES_HILL](#GltfState.ToneMaps.ACES_HILL)
            * [.NONE](#GltfState.ToneMaps.NONE)
        * [.BoundingVolumeMode](#GltfState.BoundingVolumeMode)
            * [.NONE](#GltfState.BoundingVolumeMode.NONE)
            * [.ALL](#GltfState.BoundingVolumeMode.ALL)
        * [.DebugShapeStyle](#GltfState.DebugShapeStyle)
            * [.WIREFRAME](#GltfState.DebugShapeStyle.WIREFRAME)
            * [.SOLID](#GltfState.DebugShapeStyle.SOLID)
            * [.BOTH](#GltfState.DebugShapeStyle.BOTH)
        * [.DebugShapeColor](#GltfState.DebugShapeColor)
            * [.UNIFORM](#GltfState.DebugShapeColor.UNIFORM)
            * [.DEPTH](#GltfState.DebugShapeColor.DEPTH)
            * [.TYPE](#GltfState.DebugShapeColor.TYPE)
        * [.ClippingOrientations](#GltfState.ClippingOrientations)
            * [.AXIS_ALIGNED](#GltfState.ClippingOrientations.AXIS_ALIGNED)
            * [.VIEW_ALIGNED](#GltfState.ClippingOrientations.VIEW_ALIGNED)
        * [.DebugOutput](#GltfState.DebugOutput)
            * [.NONE](#GltfState.DebugOutput.NONE)
            * [.generic](#GltfState.DebugOutput.generic)
                * [.NORMAL](#GltfState.DebugOutput.generic.NORMAL)
                * [.ALPHA](#GltfState.DebugOutput.generic.ALPHA)
                * [.OCCLUSION](#GltfState.DebugOutput.generic.OCCLUSION)
                * [.EMISSIVE](#GltfState.DebugOutput.generic.EMISSIVE)
            * [.shading](#GltfState.DebugOutput.shading)
                * [.GEOMETRYNORMAL](#GltfState.DebugOutput.shading.GEOMETRYNORMAL)
                * [.TANGENT](#GltfState.DebugOutput.shading.TANGENT)
                * [.BITANGENT](#GltfState.DebugOutput.shading.BITANGENT)
                * [.TANGENTW](#GltfState.DebugOutput.shading.TANGENTW)
                * [.WORLDSPACENORMAL](#GltfState.DebugOutput.shading.WORLDSPACENORMAL)
            * [.mr](#GltfState.DebugOutput.mr)
                * [.BASECOLOR](#GltfState.DebugOutput.mr.BASECOLOR)
                * [.METALLIC](#GltfState.DebugOutput.mr.METALLIC)
                * [.ROUGHNESS](#GltfState.DebugOutput.mr.ROUGHNESS)
            * [.clearcoat](#GltfState.DebugOutput.clearcoat)
                * [.CLEARCOAT_FACTOR](#GltfState.DebugOutput.clearcoat.CLEARCOAT_FACTOR)
                * [.CLEARCOAT_ROUGHNESS](#GltfState.DebugOutput.clearcoat.CLEARCOAT_ROUGHNESS)
                * [.CLEARCOAT_NORMAL](#GltfState.DebugOutput.clearcoat.CLEARCOAT_NORMAL)
            * [.sheen](#GltfState.DebugOutput.sheen)
                * [.SHEEN_COLOR](#GltfState.DebugOutput.sheen.SHEEN_COLOR)
                * [.SHEEN_ROUGHNESS](#GltfState.DebugOutput.sheen.SHEEN_ROUGHNESS)
            * [.specular](#GltfState.DebugOutput.specular)
                * [.SPECULAR_FACTOR](#GltfState.DebugOutput.specular.SPECULAR_FACTOR)
                * [.SPECULAR_COLOR](#GltfState.DebugOutput.specular.SPECULAR_COLOR)
            * [.transmission](#GltfState.DebugOutput.transmission)
                * [.TRANSMISSION_FACTOR](#GltfState.DebugOutput.transmission.TRANSMISSION_FACTOR)
            * [.volume](#GltfState.DebugOutput.volume)
                * [.VOLUME_THICKNESS](#GltfState.DebugOutput.volume.VOLUME_THICKNESS)
                * [.VOLUME_ATTENUATION_DISTANCE](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_DISTANCE)
                * [.VOLUME_ATTENUATION_COLOR](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_COLOR)
            * [.ior](#GltfState.DebugOutput.ior)
                * [.IOR](#GltfState.DebugOutput.ior.IOR)
            * [.dispersion](#GltfState.DebugOutput.dispersion)
                * [.DISPERSION](#GltfState.DebugOutput.dispersion.DISPERSION)
            * [.diffuseTransmission](#GltfState.DebugOutput.diffuseTransmission)
                * [.DIFFUSE_TRANSMISSION_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_FACTOR)
                * [.DIFFUSE_TRANSMISSION_COLOR_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_COLOR_FACTOR)
            * [.iridescence](#GltfState.DebugOutput.iridescence)
                * [.IRIDESCENCE_FACTOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_FACTOR)
                * [.IRIDESCENCE_THICKNESS](#GltfState.DebugOutput.iridescence.IRIDESCENCE_THICKNESS)
                * [.IRIDESCENCE_IOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_IOR)
            * [.retroreflection](#GltfState.DebugOutput.retroreflection)
                * [.RETROREFLECTION_FACTOR](#GltfState.DebugOutput.retroreflection.RETROREFLECTION_FACTOR)
            * [.anisotropy](#GltfState.DebugOutput.anisotropy)
                * [.ANISOTROPIC_STRENGTH](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_STRENGTH)
                * [.ANISOTROPIC_DIRECTION](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_DIRECTION)
            * [.emissiveStrength](#GltfState.DebugOutput.emissiveStrength)
                * [.EMISSIVE_STRENGTH](#GltfState.DebugOutput.emissiveStrength.EMISSIVE_STRENGTH)
            * [.misc](#GltfState.DebugOutput.misc)
                * [.PICKING_COLOR](#GltfState.DebugOutput.misc.PICKING_COLOR)

<a name="new_GltfState_new"></a>

### new GltfState(view)
GltfState represents all state that can be visualized in a view. You could have
multiple GltfStates configured and switch between them on demand.


| Param | Type | Description |
| --- | --- | --- |
| view | <code>\*</code> | GltfView to which this state belongs |

<a name="GltfState+gltf"></a>

### gltfState.gltf
loaded gltf data @see ResourceLoader.loadGltf

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+environment"></a>

### gltfState.environment
loaded environment data @see ResourceLoader.loadEnvironment

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+userCamera"></a>

### gltfState.userCamera
user camera @see UserCamera, convenient camera controls

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+sceneIndex"></a>

### gltfState.sceneIndex
gltf scene that is visible in the view

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+cameraNodeIndex"></a>

### gltfState.cameraNodeIndex
index of the camera node that is used to render the view. a
value of 'undefined' enables the user camera

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+animationIndices"></a>

### gltfState.animationIndices
indices of active animations

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+animationTimer"></a>

### gltfState.animationTimer
animation timer allows to control the animation time

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+variant"></a>

### gltfState.variant
KHR_materials_variants: the name of the active variant, or undefined for none

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+graphController"></a>

### gltfState.graphController
the graph controller allows selecting and playing graphs from KHR_interactivity

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+selectionCallback"></a>

### gltfState.selectionCallback
callback for selection: (selectionInfo : {
node,
position,
rayOrigin,
controller }) => {}

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+hoverCallback"></a>

### gltfState.hoverCallback
callback for hovering: (hoverInfo : { node, controller }) => {}

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+beforeDrawCallback"></a>

### gltfState.beforeDrawCallback
callback run each frame once animations, interactivity and physics have
updated the scene, right before it is drawn: (state) => {}. Node world
transforms are current here, so e.g. a camera can be moved with a node
without trailing it by a frame.

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+triggerSelection"></a>

### gltfState.triggerSelection
If the renderer should compute selection information in the next frame. Is automatically reset after the frame is rendered

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+enableHover"></a>

### gltfState.enableHover
If the renderer should compute hover information in the next frame.

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+needsRedraw"></a>

### gltfState.needsRedraw
Indicates whether the view needs to be redrawn, currently used to indicate new sorting orders for gaussian splatting

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  
<a name="GltfState+renderingParameters"></a>

### gltfState.renderingParameters
parameters used to configure the rendering

**Kind**: instance property of [<code>GltfState</code>](#GltfState)  

* [.renderingParameters](#GltfState+renderingParameters)
    * [.morphing](#GltfState+renderingParameters.morphing)
    * [.skinning](#GltfState+renderingParameters.skinning)
    * [.wireframe](#GltfState+renderingParameters.wireframe)
    * [.lightGizmos](#GltfState+renderingParameters.lightGizmos)
    * [.cameraGizmos](#GltfState+renderingParameters.cameraGizmos)
    * [.jointGizmos](#GltfState+renderingParameters.jointGizmos)
    * [.aabbGizmos](#GltfState+renderingParameters.aabbGizmos)
    * [.enabledExtensions](#GltfState+renderingParameters.enabledExtensions)
        * [.KHR_materials_clearcoat](#GltfState+renderingParameters.enabledExtensions.KHR_materials_clearcoat)
        * [.KHR_materials_sheen](#GltfState+renderingParameters.enabledExtensions.KHR_materials_sheen)
        * [.KHR_materials_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_transmission)
        * [.KHR_materials_volume](#GltfState+renderingParameters.enabledExtensions.KHR_materials_volume)
        * [.KHR_materials_scatter](#GltfState+renderingParameters.enabledExtensions.KHR_materials_scatter)
        * [.KHR_materials_ior](#GltfState+renderingParameters.enabledExtensions.KHR_materials_ior)
        * [.KHR_materials_specular](#GltfState+renderingParameters.enabledExtensions.KHR_materials_specular)
        * [.KHR_materials_iridescence](#GltfState+renderingParameters.enabledExtensions.KHR_materials_iridescence)
        * [.KHR_materials_diffuse_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_diffuse_transmission)
        * [.KHR_materials_anisotropy](#GltfState+renderingParameters.enabledExtensions.KHR_materials_anisotropy)
        * [.KHR_materials_dispersion](#GltfState+renderingParameters.enabledExtensions.KHR_materials_dispersion)
        * [.KHR_materials_emissive_strength](#GltfState+renderingParameters.enabledExtensions.KHR_materials_emissive_strength)
        * [.KHR_materials_retroreflection](#GltfState+renderingParameters.enabledExtensions.KHR_materials_retroreflection)
        * [.KHR_interactivity](#GltfState+renderingParameters.enabledExtensions.KHR_interactivity)
        * [.KHR_node_hoverability](#GltfState+renderingParameters.enabledExtensions.KHR_node_hoverability)
        * [.KHR_node_selectability](#GltfState+renderingParameters.enabledExtensions.KHR_node_selectability)
        * [.KHR_node_visibility](#GltfState+renderingParameters.enabledExtensions.KHR_node_visibility)
        * [.KHR_gaussian_splatting](#GltfState+renderingParameters.enabledExtensions.KHR_gaussian_splatting)
    * [.clearColor](#GltfState+renderingParameters.clearColor)
    * [.exposure](#GltfState+renderingParameters.exposure)
    * [.usePunctual](#GltfState+renderingParameters.usePunctual)
    * [.useIBL](#GltfState+renderingParameters.useIBL)
    * [.iblIntensity](#GltfState+renderingParameters.iblIntensity)
    * [.renderEnvironmentMap](#GltfState+renderingParameters.renderEnvironmentMap)
    * [.blurEnvironmentMap](#GltfState+renderingParameters.blurEnvironmentMap)
    * [.useUniformEnvironment](#GltfState+renderingParameters.useUniformEnvironment)
    * [.uniformEnvironmentColor](#GltfState+renderingParameters.uniformEnvironmentColor)
    * [.toneMap](#GltfState+renderingParameters.toneMap)
    * [.debugOutput](#GltfState+renderingParameters.debugOutput)
    * [.environmentRotation](#GltfState+renderingParameters.environmentRotation)
    * [.useDirectionalLightsWithDisabledIBL](#GltfState+renderingParameters.useDirectionalLightsWithDisabledIBL)
    * [.internalMSAA](#GltfState+renderingParameters.internalMSAA)
    * [.floatingPointFramebuffer](#GltfState+renderingParameters.floatingPointFramebuffer)
    * [.cullByBoundingVolume](#GltfState+renderingParameters.cullByBoundingVolume)
    * [.debugShapes](#GltfState+renderingParameters.debugShapes)
        * [.boundingVolumes](#GltfState+renderingParameters.debugShapes.boundingVolumes)
        * [.allShapes](#GltfState+renderingParameters.debugShapes.allShapes)
        * [.style](#GltfState+renderingParameters.debugShapes.style)
        * [.colorMode](#GltfState+renderingParameters.debugShapes.colorMode)
        * [.depthTest](#GltfState+renderingParameters.debugShapes.depthTest)
        * [.highlightNonEnclosing](#GltfState+renderingParameters.debugShapes.highlightNonEnclosing)
    * [.clipping](#GltfState+renderingParameters.clipping)
        * [.enabled](#GltfState+renderingParameters.clipping.enabled)
        * [.orientation](#GltfState+renderingParameters.clipping.orientation)
        * [.min](#GltfState+renderingParameters.clipping.min)
        * [.max](#GltfState+renderingParameters.clipping.max)

<a name="GltfState+renderingParameters.morphing"></a>

#### renderingParameters.morphing
morphing between vertices

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.skinning"></a>

#### renderingParameters.skinning
skin / skeleton

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.wireframe"></a>

#### renderingParameters.wireframe
overlay the triangle edges of all meshes as black lines (wireframe), requires WEBGL_polygon_mode

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.lightGizmos"></a>

#### renderingParameters.lightGizmos
draw debug gizmos for the scene's lights

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.cameraGizmos"></a>

#### renderingParameters.cameraGizmos
draw debug gizmos for the scene's cameras

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.jointGizmos"></a>

#### renderingParameters.jointGizmos
draw debug gizmos for skeletal joints

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.aabbGizmos"></a>

#### renderingParameters.aabbGizmos
draw debug gizmos for mesh bounds

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.enabledExtensions"></a>

#### renderingParameters.enabledExtensions
enabled extensions

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  

* [.enabledExtensions](#GltfState+renderingParameters.enabledExtensions)
    * [.KHR_materials_clearcoat](#GltfState+renderingParameters.enabledExtensions.KHR_materials_clearcoat)
    * [.KHR_materials_sheen](#GltfState+renderingParameters.enabledExtensions.KHR_materials_sheen)
    * [.KHR_materials_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_transmission)
    * [.KHR_materials_volume](#GltfState+renderingParameters.enabledExtensions.KHR_materials_volume)
    * [.KHR_materials_scatter](#GltfState+renderingParameters.enabledExtensions.KHR_materials_scatter)
    * [.KHR_materials_ior](#GltfState+renderingParameters.enabledExtensions.KHR_materials_ior)
    * [.KHR_materials_specular](#GltfState+renderingParameters.enabledExtensions.KHR_materials_specular)
    * [.KHR_materials_iridescence](#GltfState+renderingParameters.enabledExtensions.KHR_materials_iridescence)
    * [.KHR_materials_diffuse_transmission](#GltfState+renderingParameters.enabledExtensions.KHR_materials_diffuse_transmission)
    * [.KHR_materials_anisotropy](#GltfState+renderingParameters.enabledExtensions.KHR_materials_anisotropy)
    * [.KHR_materials_dispersion](#GltfState+renderingParameters.enabledExtensions.KHR_materials_dispersion)
    * [.KHR_materials_emissive_strength](#GltfState+renderingParameters.enabledExtensions.KHR_materials_emissive_strength)
    * [.KHR_materials_retroreflection](#GltfState+renderingParameters.enabledExtensions.KHR_materials_retroreflection)
    * [.KHR_interactivity](#GltfState+renderingParameters.enabledExtensions.KHR_interactivity)
    * [.KHR_node_hoverability](#GltfState+renderingParameters.enabledExtensions.KHR_node_hoverability)
    * [.KHR_node_selectability](#GltfState+renderingParameters.enabledExtensions.KHR_node_selectability)
    * [.KHR_node_visibility](#GltfState+renderingParameters.enabledExtensions.KHR_node_visibility)
    * [.KHR_gaussian_splatting](#GltfState+renderingParameters.enabledExtensions.KHR_gaussian_splatting)

<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_clearcoat"></a>

##### enabledExtensions.KHR\_materials\_clearcoat
KHR_materials_clearcoat adds a clear coat layer on top of the glTF base material

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_sheen"></a>

##### enabledExtensions.KHR\_materials\_sheen
KHR_materials_sheen adds a sheen layer on top of the glTF base material

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_transmission"></a>

##### enabledExtensions.KHR\_materials\_transmission
KHR_materials_transmission adds physical-based transparency

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_volume"></a>

##### enabledExtensions.KHR\_materials\_volume
KHR_materials_volume adds support for volumetric materials. Used together with KHR_materials_transmission and KHR_materials_diffuse_transmission

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_scatter"></a>

##### enabledExtensions.KHR\_materials\_scatter
KHR_materials_scatter defines scattering properties for both thin-walled and volumetric materials. Used together with KHR_materials_transmission and optionally KHR_materials_volume

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_ior"></a>

##### enabledExtensions.KHR\_materials\_ior
KHR_materials_ior makes the index of refraction configurable

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_specular"></a>

##### enabledExtensions.KHR\_materials\_specular
KHR_materials_specular allows configuring specular color (f0 color) and amount of specular reflection

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_iridescence"></a>

##### enabledExtensions.KHR\_materials\_iridescence
KHR_materials_iridescence adds a thin-film iridescence effect

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_diffuse_transmission"></a>

##### enabledExtensions.KHR\_materials\_diffuse\_transmission
KHR_materials_diffuse_transmission allows light to pass diffusely through the material

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_anisotropy"></a>

##### enabledExtensions.KHR\_materials\_anisotropy
KHR_materials_anisotropy defines microfacet grooves in the surface, stretching the specular reflection on the surface

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_dispersion"></a>

##### enabledExtensions.KHR\_materials\_dispersion
KHR_materials_dispersion defines configuring the strength of the angular separation of colors (chromatic abberation)

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_emissive_strength"></a>

##### enabledExtensions.KHR\_materials\_emissive\_strength
KHR_materials_emissive_strength enables emissive factors larger than 1.0

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_materials_retroreflection"></a>

##### enabledExtensions.KHR\_materials\_retroreflection
KHR_materials_retroreflection adds a retroreflective response to the metallic and dielectric BRDFs

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_interactivity"></a>

##### enabledExtensions.KHR\_interactivity
KHR_interactivity enables execution of a behavior graph

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_node_hoverability"></a>

##### enabledExtensions.KHR\_node\_hoverability
KHR_node_hoverability enables hovering over nodes

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_node_selectability"></a>

##### enabledExtensions.KHR\_node\_selectability
KHR_node_selectability enables selecting nodes

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_node_visibility"></a>

##### enabledExtensions.KHR\_node\_visibility
KHR_node_visibility enables controlling the visibility of nodes

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.enabledExtensions.KHR_gaussian_splatting"></a>

##### enabledExtensions.KHR\_gaussian\_splatting
KHR_gaussian_splatting

**Kind**: static property of [<code>enabledExtensions</code>](#GltfState+renderingParameters.enabledExtensions)  
<a name="GltfState+renderingParameters.clearColor"></a>

#### renderingParameters.clearColor
clear color expressed as list of floats in the range [0, 1]

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.exposure"></a>

#### renderingParameters.exposure
exposure factor

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.usePunctual"></a>

#### renderingParameters.usePunctual
KHR_lights_punctual

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.useIBL"></a>

#### renderingParameters.useIBL
image based lighting

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.iblIntensity"></a>

#### renderingParameters.iblIntensity
image based lighting intensity

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.renderEnvironmentMap"></a>

#### renderingParameters.renderEnvironmentMap
render the environment map in the background

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.blurEnvironmentMap"></a>

#### renderingParameters.blurEnvironmentMap
apply blur to the background environment map

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.useUniformEnvironment"></a>

#### renderingParameters.useUniformEnvironment
illuminate with a uniform color instead of the environment map

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.uniformEnvironmentColor"></a>

#### renderingParameters.uniformEnvironmentColor
the uniform color used when useUniformEnvironment is set

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.toneMap"></a>

#### renderingParameters.toneMap
which tonemap to use, use KHR_PBR_NEUTRAL for best color reproduction

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.debugOutput"></a>

#### renderingParameters.debugOutput
render some debug output channes, such as for example the normals

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.environmentRotation"></a>

#### renderingParameters.environmentRotation
By default the front face of the environment is +Z (90)
Front faces:
+X = 0
+Z = 90
-X = 180
-Z = 270

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.useDirectionalLightsWithDisabledIBL"></a>

#### renderingParameters.useDirectionalLightsWithDisabledIBL
If this is set to true, directional lights will be generated if IBL is disabled

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.internalMSAA"></a>

#### renderingParameters.internalMSAA
MSAA used for cases which are not handled by the browser (e.g. Transmission)

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.floatingPointFramebuffer"></a>

#### renderingParameters.floatingPointFramebuffer
Use RGBA16F floating-point main framebuffer instead of RGBA8

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.cullByBoundingVolume"></a>

#### renderingParameters.cullByBoundingVolume
skip nodes whose glTF 2.1 bounding volume is outside the view

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  
<a name="GltfState+renderingParameters.debugShapes"></a>

#### renderingParameters.debugShapes
debug visualization of glTF 2.1 shapes and bounding volumes

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  

* [.debugShapes](#GltfState+renderingParameters.debugShapes)
    * [.boundingVolumes](#GltfState+renderingParameters.debugShapes.boundingVolumes)
    * [.allShapes](#GltfState+renderingParameters.debugShapes.allShapes)
    * [.style](#GltfState+renderingParameters.debugShapes.style)
    * [.colorMode](#GltfState+renderingParameters.debugShapes.colorMode)
    * [.depthTest](#GltfState+renderingParameters.debugShapes.depthTest)
    * [.highlightNonEnclosing](#GltfState+renderingParameters.debugShapes.highlightNonEnclosing)

<a name="GltfState+renderingParameters.debugShapes.boundingVolumes"></a>

##### debugShapes.boundingVolumes
draw node bounding volumes, see [BoundingVolumeMode](#GltfState.BoundingVolumeMode)

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.debugShapes.allShapes"></a>

##### debugShapes.allShapes
draw every entry of the shapes array at the nodes referencing it

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.debugShapes.style"></a>

##### debugShapes.style
how shapes are drawn, see [DebugShapeStyle](#GltfState.DebugShapeStyle)

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.debugShapes.colorMode"></a>

##### debugShapes.colorMode
how shapes are coloured, see [DebugShapeColor](#GltfState.DebugShapeColor)

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.debugShapes.depthTest"></a>

##### debugShapes.depthTest
when false, shapes are drawn through geometry (x-ray)

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.debugShapes.highlightNonEnclosing"></a>

##### debugShapes.highlightNonEnclosing
flag bounding volumes that fail to enclose their node's geometry

**Kind**: static property of [<code>debugShapes</code>](#GltfState+renderingParameters.debugShapes)  
<a name="GltfState+renderingParameters.clipping"></a>

#### renderingParameters.clipping
cuboid of six clipping planes that cuts the model open for inspection.
Requires WEBGL_clip_cull_distance, which is not available on all
browsers/platforms; setting enabled to true has no effect where it
is unsupported.

**Kind**: static property of [<code>renderingParameters</code>](#GltfState+renderingParameters)  

* [.clipping](#GltfState+renderingParameters.clipping)
    * [.enabled](#GltfState+renderingParameters.clipping.enabled)
    * [.orientation](#GltfState+renderingParameters.clipping.orientation)
    * [.min](#GltfState+renderingParameters.clipping.min)
    * [.max](#GltfState+renderingParameters.clipping.max)

<a name="GltfState+renderingParameters.clipping.enabled"></a>

##### clipping.enabled
discard everything outside the cuboid. Requires WEBGL_clip_cull_distance

**Kind**: static property of [<code>clipping</code>](#GltfState+renderingParameters.clipping)  
<a name="GltfState+renderingParameters.clipping.orientation"></a>

##### clipping.orientation
space the cuboid is aligned to @see GltfState.ClippingOrientations

**Kind**: static property of [<code>clipping</code>](#GltfState+renderingParameters.clipping)  
<a name="GltfState+renderingParameters.clipping.min"></a>

##### clipping.min
per axis lower bound of the kept region, as a fraction of the scene extents in [0, 1]

**Kind**: static property of [<code>clipping</code>](#GltfState+renderingParameters.clipping)  
<a name="GltfState+renderingParameters.clipping.max"></a>

##### clipping.max
per axis upper bound of the kept region, as a fraction of the scene extents in [0, 1]

**Kind**: static property of [<code>clipping</code>](#GltfState+renderingParameters.clipping)  
<a name="GltfState.ToneMaps"></a>

### GltfState.ToneMaps
ToneMaps enum for the different tonemappings that are supported
by gltf sample viewer

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.ToneMaps](#GltfState.ToneMaps)
    * [.KHR_PBR_NEUTRAL](#GltfState.ToneMaps.KHR_PBR_NEUTRAL)
    * [.ACES_HILL_EXPOSURE_BOOST](#GltfState.ToneMaps.ACES_HILL_EXPOSURE_BOOST)
    * [.ACES_NARKOWICZ](#GltfState.ToneMaps.ACES_NARKOWICZ)
    * [.ACES_HILL](#GltfState.ToneMaps.ACES_HILL)
    * [.NONE](#GltfState.ToneMaps.NONE)

<a name="GltfState.ToneMaps.KHR_PBR_NEUTRAL"></a>

#### ToneMaps.KHR\_PBR\_NEUTRAL
Khronos PBR neutral tone mapping, see https://github.com/KhronosGroup/ToneMapping, https://modelviewer.dev/examples/tone-mapping

**Kind**: static property of [<code>ToneMaps</code>](#GltfState.ToneMaps)  
<a name="GltfState.ToneMaps.ACES_HILL_EXPOSURE_BOOST"></a>

#### ToneMaps.ACES\_HILL\_EXPOSURE\_BOOST
ACES sRGB RRT+ODT implementation for 3D Commerce based on Stephen Hill's implementation with a exposure factor of 1.0 / 0.6

**Kind**: static property of [<code>ToneMaps</code>](#GltfState.ToneMaps)  
<a name="GltfState.ToneMaps.ACES_NARKOWICZ"></a>

#### ToneMaps.ACES\_NARKOWICZ
fast implementation of the ACES sRGB RRT+ODT based on Krzysztof Narkowicz' implementation

**Kind**: static property of [<code>ToneMaps</code>](#GltfState.ToneMaps)  
<a name="GltfState.ToneMaps.ACES_HILL"></a>

#### ToneMaps.ACES\_HILL
more accurate implementation of the ACES sRGB RRT+ODT based on Stephen Hill's implementation

**Kind**: static property of [<code>ToneMaps</code>](#GltfState.ToneMaps)  
<a name="GltfState.ToneMaps.NONE"></a>

#### ToneMaps.NONE
Linear mapping, clamped at 1.0 per channel

**Kind**: static property of [<code>ToneMaps</code>](#GltfState.ToneMaps)  
<a name="GltfState.BoundingVolumeMode"></a>

### GltfState.BoundingVolumeMode
Which node bounding volumes the shape debug pass draws

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.BoundingVolumeMode](#GltfState.BoundingVolumeMode)
    * [.NONE](#GltfState.BoundingVolumeMode.NONE)
    * [.ALL](#GltfState.BoundingVolumeMode.ALL)

<a name="GltfState.BoundingVolumeMode.NONE"></a>

#### BoundingVolumeMode.NONE
bounding volumes are not drawn

**Kind**: static property of [<code>BoundingVolumeMode</code>](#GltfState.BoundingVolumeMode)  
<a name="GltfState.BoundingVolumeMode.ALL"></a>

#### BoundingVolumeMode.ALL
draw the bounding volume of every node in the scene

**Kind**: static property of [<code>BoundingVolumeMode</code>](#GltfState.BoundingVolumeMode)  
<a name="GltfState.DebugShapeStyle"></a>

### GltfState.DebugShapeStyle
How the shape debug pass draws a shape

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.DebugShapeStyle](#GltfState.DebugShapeStyle)
    * [.WIREFRAME](#GltfState.DebugShapeStyle.WIREFRAME)
    * [.SOLID](#GltfState.DebugShapeStyle.SOLID)
    * [.BOTH](#GltfState.DebugShapeStyle.BOTH)

<a name="GltfState.DebugShapeStyle.WIREFRAME"></a>

#### DebugShapeStyle.WIREFRAME
edges only

**Kind**: static property of [<code>DebugShapeStyle</code>](#GltfState.DebugShapeStyle)  
<a name="GltfState.DebugShapeStyle.SOLID"></a>

#### DebugShapeStyle.SOLID
translucent solid surfaces

**Kind**: static property of [<code>DebugShapeStyle</code>](#GltfState.DebugShapeStyle)  
<a name="GltfState.DebugShapeStyle.BOTH"></a>

#### DebugShapeStyle.BOTH
translucent solid surfaces with their edges on top

**Kind**: static property of [<code>DebugShapeStyle</code>](#GltfState.DebugShapeStyle)  
<a name="GltfState.DebugShapeColor"></a>

### GltfState.DebugShapeColor
How the shape debug pass colours a shape

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.DebugShapeColor](#GltfState.DebugShapeColor)
    * [.UNIFORM](#GltfState.DebugShapeColor.UNIFORM)
    * [.DEPTH](#GltfState.DebugShapeColor.DEPTH)
    * [.TYPE](#GltfState.DebugShapeColor.TYPE)

<a name="GltfState.DebugShapeColor.UNIFORM"></a>

#### DebugShapeColor.UNIFORM
one colour for everything

**Kind**: static property of [<code>DebugShapeColor</code>](#GltfState.DebugShapeColor)  
<a name="GltfState.DebugShapeColor.DEPTH"></a>

#### DebugShapeColor.DEPTH
by depth in the node hierarchy, which makes a bounding volume hierarchy legible

**Kind**: static property of [<code>DebugShapeColor</code>](#GltfState.DebugShapeColor)  
<a name="GltfState.DebugShapeColor.TYPE"></a>

#### DebugShapeColor.TYPE
by shape type

**Kind**: static property of [<code>DebugShapeColor</code>](#GltfState.DebugShapeColor)  
<a name="GltfState.ClippingOrientations"></a>

### GltfState.ClippingOrientations
ClippingOrientations enum for the space the clipping cuboid is aligned to

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.ClippingOrientations](#GltfState.ClippingOrientations)
    * [.AXIS_ALIGNED](#GltfState.ClippingOrientations.AXIS_ALIGNED)
    * [.VIEW_ALIGNED](#GltfState.ClippingOrientations.VIEW_ALIGNED)

<a name="GltfState.ClippingOrientations.AXIS_ALIGNED"></a>

#### ClippingOrientations.AXIS\_ALIGNED
the cuboid is aligned to the world axes

**Kind**: static property of [<code>ClippingOrientations</code>](#GltfState.ClippingOrientations)  
<a name="GltfState.ClippingOrientations.VIEW_ALIGNED"></a>

#### ClippingOrientations.VIEW\_ALIGNED
the cuboid is aligned to the camera, so it cuts towards the viewer

**Kind**: static property of [<code>ClippingOrientations</code>](#GltfState.ClippingOrientations)  
<a name="GltfState.DebugOutput"></a>

### GltfState.DebugOutput
DebugOutput enum for selecting debug output channels
such as "NORMAL"

**Kind**: static property of [<code>GltfState</code>](#GltfState)  

* [.DebugOutput](#GltfState.DebugOutput)
    * [.NONE](#GltfState.DebugOutput.NONE)
    * [.generic](#GltfState.DebugOutput.generic)
        * [.NORMAL](#GltfState.DebugOutput.generic.NORMAL)
        * [.ALPHA](#GltfState.DebugOutput.generic.ALPHA)
        * [.OCCLUSION](#GltfState.DebugOutput.generic.OCCLUSION)
        * [.EMISSIVE](#GltfState.DebugOutput.generic.EMISSIVE)
    * [.shading](#GltfState.DebugOutput.shading)
        * [.GEOMETRYNORMAL](#GltfState.DebugOutput.shading.GEOMETRYNORMAL)
        * [.TANGENT](#GltfState.DebugOutput.shading.TANGENT)
        * [.BITANGENT](#GltfState.DebugOutput.shading.BITANGENT)
        * [.TANGENTW](#GltfState.DebugOutput.shading.TANGENTW)
        * [.WORLDSPACENORMAL](#GltfState.DebugOutput.shading.WORLDSPACENORMAL)
    * [.mr](#GltfState.DebugOutput.mr)
        * [.BASECOLOR](#GltfState.DebugOutput.mr.BASECOLOR)
        * [.METALLIC](#GltfState.DebugOutput.mr.METALLIC)
        * [.ROUGHNESS](#GltfState.DebugOutput.mr.ROUGHNESS)
    * [.clearcoat](#GltfState.DebugOutput.clearcoat)
        * [.CLEARCOAT_FACTOR](#GltfState.DebugOutput.clearcoat.CLEARCOAT_FACTOR)
        * [.CLEARCOAT_ROUGHNESS](#GltfState.DebugOutput.clearcoat.CLEARCOAT_ROUGHNESS)
        * [.CLEARCOAT_NORMAL](#GltfState.DebugOutput.clearcoat.CLEARCOAT_NORMAL)
    * [.sheen](#GltfState.DebugOutput.sheen)
        * [.SHEEN_COLOR](#GltfState.DebugOutput.sheen.SHEEN_COLOR)
        * [.SHEEN_ROUGHNESS](#GltfState.DebugOutput.sheen.SHEEN_ROUGHNESS)
    * [.specular](#GltfState.DebugOutput.specular)
        * [.SPECULAR_FACTOR](#GltfState.DebugOutput.specular.SPECULAR_FACTOR)
        * [.SPECULAR_COLOR](#GltfState.DebugOutput.specular.SPECULAR_COLOR)
    * [.transmission](#GltfState.DebugOutput.transmission)
        * [.TRANSMISSION_FACTOR](#GltfState.DebugOutput.transmission.TRANSMISSION_FACTOR)
    * [.volume](#GltfState.DebugOutput.volume)
        * [.VOLUME_THICKNESS](#GltfState.DebugOutput.volume.VOLUME_THICKNESS)
        * [.VOLUME_ATTENUATION_DISTANCE](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_DISTANCE)
        * [.VOLUME_ATTENUATION_COLOR](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_COLOR)
    * [.ior](#GltfState.DebugOutput.ior)
        * [.IOR](#GltfState.DebugOutput.ior.IOR)
    * [.dispersion](#GltfState.DebugOutput.dispersion)
        * [.DISPERSION](#GltfState.DebugOutput.dispersion.DISPERSION)
    * [.diffuseTransmission](#GltfState.DebugOutput.diffuseTransmission)
        * [.DIFFUSE_TRANSMISSION_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_FACTOR)
        * [.DIFFUSE_TRANSMISSION_COLOR_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_COLOR_FACTOR)
    * [.iridescence](#GltfState.DebugOutput.iridescence)
        * [.IRIDESCENCE_FACTOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_FACTOR)
        * [.IRIDESCENCE_THICKNESS](#GltfState.DebugOutput.iridescence.IRIDESCENCE_THICKNESS)
        * [.IRIDESCENCE_IOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_IOR)
    * [.retroreflection](#GltfState.DebugOutput.retroreflection)
        * [.RETROREFLECTION_FACTOR](#GltfState.DebugOutput.retroreflection.RETROREFLECTION_FACTOR)
    * [.anisotropy](#GltfState.DebugOutput.anisotropy)
        * [.ANISOTROPIC_STRENGTH](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_STRENGTH)
        * [.ANISOTROPIC_DIRECTION](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_DIRECTION)
    * [.emissiveStrength](#GltfState.DebugOutput.emissiveStrength)
        * [.EMISSIVE_STRENGTH](#GltfState.DebugOutput.emissiveStrength.EMISSIVE_STRENGTH)
    * [.misc](#GltfState.DebugOutput.misc)
        * [.PICKING_COLOR](#GltfState.DebugOutput.misc.PICKING_COLOR)

<a name="GltfState.DebugOutput.NONE"></a>

#### DebugOutput.NONE
standard rendering - debug output is disabled

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.generic"></a>

#### DebugOutput.generic
generic debug outputs

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.generic](#GltfState.DebugOutput.generic)
    * [.NORMAL](#GltfState.DebugOutput.generic.NORMAL)
    * [.ALPHA](#GltfState.DebugOutput.generic.ALPHA)
    * [.OCCLUSION](#GltfState.DebugOutput.generic.OCCLUSION)
    * [.EMISSIVE](#GltfState.DebugOutput.generic.EMISSIVE)

<a name="GltfState.DebugOutput.generic.NORMAL"></a>

##### generic.NORMAL
output the normal texture value

**Kind**: static property of [<code>generic</code>](#GltfState.DebugOutput.generic)  
<a name="GltfState.DebugOutput.generic.ALPHA"></a>

##### generic.ALPHA
output the alpha value

**Kind**: static property of [<code>generic</code>](#GltfState.DebugOutput.generic)  
<a name="GltfState.DebugOutput.generic.OCCLUSION"></a>

##### generic.OCCLUSION
output the occlusion value

**Kind**: static property of [<code>generic</code>](#GltfState.DebugOutput.generic)  
<a name="GltfState.DebugOutput.generic.EMISSIVE"></a>

##### generic.EMISSIVE
output the emissive value

**Kind**: static property of [<code>generic</code>](#GltfState.DebugOutput.generic)  
<a name="GltfState.DebugOutput.shading"></a>

#### DebugOutput.shading
the geometric and shading normal/tangent frame

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.shading](#GltfState.DebugOutput.shading)
    * [.GEOMETRYNORMAL](#GltfState.DebugOutput.shading.GEOMETRYNORMAL)
    * [.TANGENT](#GltfState.DebugOutput.shading.TANGENT)
    * [.BITANGENT](#GltfState.DebugOutput.shading.BITANGENT)
    * [.TANGENTW](#GltfState.DebugOutput.shading.TANGENTW)
    * [.WORLDSPACENORMAL](#GltfState.DebugOutput.shading.WORLDSPACENORMAL)

<a name="GltfState.DebugOutput.shading.GEOMETRYNORMAL"></a>

##### shading.GEOMETRYNORMAL
output the normal from the TBN

**Kind**: static property of [<code>shading</code>](#GltfState.DebugOutput.shading)  
<a name="GltfState.DebugOutput.shading.TANGENT"></a>

##### shading.TANGENT
output the tangent from the TBN

**Kind**: static property of [<code>shading</code>](#GltfState.DebugOutput.shading)  
<a name="GltfState.DebugOutput.shading.BITANGENT"></a>

##### shading.BITANGENT
output the bitangent from the TBN

**Kind**: static property of [<code>shading</code>](#GltfState.DebugOutput.shading)  
<a name="GltfState.DebugOutput.shading.TANGENTW"></a>

##### shading.TANGENTW
output the tangent w from the TBN (black corresponds to -1; white to 1

**Kind**: static property of [<code>shading</code>](#GltfState.DebugOutput.shading)  
<a name="GltfState.DebugOutput.shading.WORLDSPACENORMAL"></a>

##### shading.WORLDSPACENORMAL
output the world space normals (i.e. with TBN applied)

**Kind**: static property of [<code>shading</code>](#GltfState.DebugOutput.shading)  
<a name="GltfState.DebugOutput.mr"></a>

#### DebugOutput.mr
metallic roughness

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.mr](#GltfState.DebugOutput.mr)
    * [.BASECOLOR](#GltfState.DebugOutput.mr.BASECOLOR)
    * [.METALLIC](#GltfState.DebugOutput.mr.METALLIC)
    * [.ROUGHNESS](#GltfState.DebugOutput.mr.ROUGHNESS)

<a name="GltfState.DebugOutput.mr.BASECOLOR"></a>

##### mr.BASECOLOR
output the base color value

**Kind**: static property of [<code>mr</code>](#GltfState.DebugOutput.mr)  
<a name="GltfState.DebugOutput.mr.METALLIC"></a>

##### mr.METALLIC
output the metallic value from pbr metallic roughness

**Kind**: static property of [<code>mr</code>](#GltfState.DebugOutput.mr)  
<a name="GltfState.DebugOutput.mr.ROUGHNESS"></a>

##### mr.ROUGHNESS
output the roughness value from pbr metallic roughness

**Kind**: static property of [<code>mr</code>](#GltfState.DebugOutput.mr)  
<a name="GltfState.DebugOutput.clearcoat"></a>

#### DebugOutput.clearcoat
KHR_materials_clearcoat

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.clearcoat](#GltfState.DebugOutput.clearcoat)
    * [.CLEARCOAT_FACTOR](#GltfState.DebugOutput.clearcoat.CLEARCOAT_FACTOR)
    * [.CLEARCOAT_ROUGHNESS](#GltfState.DebugOutput.clearcoat.CLEARCOAT_ROUGHNESS)
    * [.CLEARCOAT_NORMAL](#GltfState.DebugOutput.clearcoat.CLEARCOAT_NORMAL)

<a name="GltfState.DebugOutput.clearcoat.CLEARCOAT_FACTOR"></a>

##### clearcoat.CLEARCOAT\_FACTOR
output the clearcoat strength

**Kind**: static property of [<code>clearcoat</code>](#GltfState.DebugOutput.clearcoat)  
<a name="GltfState.DebugOutput.clearcoat.CLEARCOAT_ROUGHNESS"></a>

##### clearcoat.CLEARCOAT\_ROUGHNESS
output the clearcoat roughness

**Kind**: static property of [<code>clearcoat</code>](#GltfState.DebugOutput.clearcoat)  
<a name="GltfState.DebugOutput.clearcoat.CLEARCOAT_NORMAL"></a>

##### clearcoat.CLEARCOAT\_NORMAL
output the clearcoat normal

**Kind**: static property of [<code>clearcoat</code>](#GltfState.DebugOutput.clearcoat)  
<a name="GltfState.DebugOutput.sheen"></a>

#### DebugOutput.sheen
KHR_materials_sheen

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.sheen](#GltfState.DebugOutput.sheen)
    * [.SHEEN_COLOR](#GltfState.DebugOutput.sheen.SHEEN_COLOR)
    * [.SHEEN_ROUGHNESS](#GltfState.DebugOutput.sheen.SHEEN_ROUGHNESS)

<a name="GltfState.DebugOutput.sheen.SHEEN_COLOR"></a>

##### sheen.SHEEN\_COLOR
output the sheen color

**Kind**: static property of [<code>sheen</code>](#GltfState.DebugOutput.sheen)  
<a name="GltfState.DebugOutput.sheen.SHEEN_ROUGHNESS"></a>

##### sheen.SHEEN\_ROUGHNESS
output the sheen roughness

**Kind**: static property of [<code>sheen</code>](#GltfState.DebugOutput.sheen)  
<a name="GltfState.DebugOutput.specular"></a>

#### DebugOutput.specular
KHR_materials_specular

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.specular](#GltfState.DebugOutput.specular)
    * [.SPECULAR_FACTOR](#GltfState.DebugOutput.specular.SPECULAR_FACTOR)
    * [.SPECULAR_COLOR](#GltfState.DebugOutput.specular.SPECULAR_COLOR)

<a name="GltfState.DebugOutput.specular.SPECULAR_FACTOR"></a>

##### specular.SPECULAR\_FACTOR
output the specular strength

**Kind**: static property of [<code>specular</code>](#GltfState.DebugOutput.specular)  
<a name="GltfState.DebugOutput.specular.SPECULAR_COLOR"></a>

##### specular.SPECULAR\_COLOR
output the specular color

**Kind**: static property of [<code>specular</code>](#GltfState.DebugOutput.specular)  
<a name="GltfState.DebugOutput.transmission"></a>

#### DebugOutput.transmission
KHR_materials_transmission

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.transmission.TRANSMISSION_FACTOR"></a>

##### transmission.TRANSMISSION\_FACTOR
output the transmission strength

**Kind**: static property of [<code>transmission</code>](#GltfState.DebugOutput.transmission)  
<a name="GltfState.DebugOutput.volume"></a>

#### DebugOutput.volume
KHR_materials_volume

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.volume](#GltfState.DebugOutput.volume)
    * [.VOLUME_THICKNESS](#GltfState.DebugOutput.volume.VOLUME_THICKNESS)
    * [.VOLUME_ATTENUATION_DISTANCE](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_DISTANCE)
    * [.VOLUME_ATTENUATION_COLOR](#GltfState.DebugOutput.volume.VOLUME_ATTENUATION_COLOR)

<a name="GltfState.DebugOutput.volume.VOLUME_THICKNESS"></a>

##### volume.VOLUME\_THICKNESS
output the volume thickness

**Kind**: static property of [<code>volume</code>](#GltfState.DebugOutput.volume)  
<a name="GltfState.DebugOutput.volume.VOLUME_ATTENUATION_DISTANCE"></a>

##### volume.VOLUME\_ATTENUATION\_DISTANCE
output the attenuation distance

**Kind**: static property of [<code>volume</code>](#GltfState.DebugOutput.volume)  
<a name="GltfState.DebugOutput.volume.VOLUME_ATTENUATION_COLOR"></a>

##### volume.VOLUME\_ATTENUATION\_COLOR
output the attenuation color

**Kind**: static property of [<code>volume</code>](#GltfState.DebugOutput.volume)  
<a name="GltfState.DebugOutput.ior"></a>

#### DebugOutput.ior
KHR_materials_ior

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.ior.IOR"></a>

##### ior.IOR
output the index of refraction

**Kind**: static property of [<code>ior</code>](#GltfState.DebugOutput.ior)  
<a name="GltfState.DebugOutput.dispersion"></a>

#### DebugOutput.dispersion
KHR_materials_dispersion

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.dispersion.DISPERSION"></a>

##### dispersion.DISPERSION
output the dispersion strength

**Kind**: static property of [<code>dispersion</code>](#GltfState.DebugOutput.dispersion)  
<a name="GltfState.DebugOutput.diffuseTransmission"></a>

#### DebugOutput.diffuseTransmission
KHR_materials_diffuse_tranmission

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.diffuseTransmission](#GltfState.DebugOutput.diffuseTransmission)
    * [.DIFFUSE_TRANSMISSION_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_FACTOR)
    * [.DIFFUSE_TRANSMISSION_COLOR_FACTOR](#GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_COLOR_FACTOR)

<a name="GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_FACTOR"></a>

##### diffuseTransmission.DIFFUSE\_TRANSMISSION\_FACTOR
output the diffuse tranmission strength

**Kind**: static property of [<code>diffuseTransmission</code>](#GltfState.DebugOutput.diffuseTransmission)  
<a name="GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_COLOR_FACTOR"></a>

##### diffuseTransmission.DIFFUSE\_TRANSMISSION\_COLOR\_FACTOR
output the diffuse tranmission color factor

**Kind**: static property of [<code>diffuseTransmission</code>](#GltfState.DebugOutput.diffuseTransmission)  
<a name="GltfState.DebugOutput.iridescence"></a>

#### DebugOutput.iridescence
KHR_materials_iridescence

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.iridescence](#GltfState.DebugOutput.iridescence)
    * [.IRIDESCENCE_FACTOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_FACTOR)
    * [.IRIDESCENCE_THICKNESS](#GltfState.DebugOutput.iridescence.IRIDESCENCE_THICKNESS)
    * [.IRIDESCENCE_IOR](#GltfState.DebugOutput.iridescence.IRIDESCENCE_IOR)

<a name="GltfState.DebugOutput.iridescence.IRIDESCENCE_FACTOR"></a>

##### iridescence.IRIDESCENCE\_FACTOR
output the iridescence strength

**Kind**: static property of [<code>iridescence</code>](#GltfState.DebugOutput.iridescence)  
<a name="GltfState.DebugOutput.iridescence.IRIDESCENCE_THICKNESS"></a>

##### iridescence.IRIDESCENCE\_THICKNESS
output the iridescence thickness

**Kind**: static property of [<code>iridescence</code>](#GltfState.DebugOutput.iridescence)  
<a name="GltfState.DebugOutput.iridescence.IRIDESCENCE_IOR"></a>

##### iridescence.IRIDESCENCE\_IOR
output the iridescence index of refraction

**Kind**: static property of [<code>iridescence</code>](#GltfState.DebugOutput.iridescence)  
<a name="GltfState.DebugOutput.retroreflection"></a>

#### DebugOutput.retroreflection
KHR_materials_retroreflection

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.retroreflection.RETROREFLECTION_FACTOR"></a>

##### retroreflection.RETROREFLECTION\_FACTOR
output the retroreflection strength

**Kind**: static property of [<code>retroreflection</code>](#GltfState.DebugOutput.retroreflection)  
<a name="GltfState.DebugOutput.anisotropy"></a>

#### DebugOutput.anisotropy
KHR_materials_anisotropy

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  

* [.anisotropy](#GltfState.DebugOutput.anisotropy)
    * [.ANISOTROPIC_STRENGTH](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_STRENGTH)
    * [.ANISOTROPIC_DIRECTION](#GltfState.DebugOutput.anisotropy.ANISOTROPIC_DIRECTION)

<a name="GltfState.DebugOutput.anisotropy.ANISOTROPIC_STRENGTH"></a>

##### anisotropy.ANISOTROPIC\_STRENGTH
output the anisotropy strength

**Kind**: static property of [<code>anisotropy</code>](#GltfState.DebugOutput.anisotropy)  
<a name="GltfState.DebugOutput.anisotropy.ANISOTROPIC_DIRECTION"></a>

##### anisotropy.ANISOTROPIC\_DIRECTION
output the final direction as defined by the anisotropyTexture and rotation

**Kind**: static property of [<code>anisotropy</code>](#GltfState.DebugOutput.anisotropy)  
<a name="GltfState.DebugOutput.emissiveStrength"></a>

#### DebugOutput.emissiveStrength
KHR_materials_emissive_strength

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.emissiveStrength.EMISSIVE_STRENGTH"></a>

##### emissiveStrength.EMISSIVE\_STRENGTH
output the emissive strength

**Kind**: static property of [<code>emissiveStrength</code>](#GltfState.DebugOutput.emissiveStrength)  
<a name="GltfState.DebugOutput.misc"></a>

#### DebugOutput.misc
miscellaneous debug outputs

**Kind**: static property of [<code>DebugOutput</code>](#GltfState.DebugOutput)  
<a name="GltfState.DebugOutput.misc.PICKING_COLOR"></a>

##### misc.PICKING\_COLOR
color each node with its picking color (used by the picking pass)

**Kind**: static property of [<code>misc</code>](#GltfState.DebugOutput.misc)  
<a name="AnimationTimer"></a>

## AnimationTimer
AnimationTimer class to control animation playback.

**Kind**: global class  

* [AnimationTimer](#AnimationTimer)
    * [.start()](#AnimationTimer+start)
    * [.pause()](#AnimationTimer+pause)
    * [.unpause()](#AnimationTimer+unpause)
    * [.toggle()](#AnimationTimer+toggle)
    * [.reset()](#AnimationTimer+reset)
    * [.setFixedTime(timeInSec)](#AnimationTimer+setFixedTime)
    * [.setTimeOverride(timeInSec)](#AnimationTimer+setTimeOverride)
    * [.clearTimeOverride()](#AnimationTimer+clearTimeOverride)
    * [.elapsedSec()](#AnimationTimer+elapsedSec)

<a name="AnimationTimer+start"></a>

### animationTimer.start()
Start the animation timer and all animations

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+pause"></a>

### animationTimer.pause()
Pause all animations

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+unpause"></a>

### animationTimer.unpause()
Unpause all animations

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+toggle"></a>

### animationTimer.toggle()
Toggle the animation playback state

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+reset"></a>

### animationTimer.reset()
Reset the animation timer. If animations were playing, they will be restarted.

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+setFixedTime"></a>

### animationTimer.setFixedTime(timeInSec)
Plays all animations starting from the specified time

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  

| Param | Type | Description |
| --- | --- | --- |
| timeInSec | <code>number</code> | The time in seconds to set the animation timer to |

<a name="AnimationTimer+setTimeOverride"></a>

### animationTimer.setTimeOverride(timeInSec)
Sets the animation time override. While set, elapsedSec() returns this
value instead of the running clock, which keeps advancing underneath.

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  

| Param | Type | Description |
| --- | --- | --- |
| timeInSec | <code>number</code> | The time in seconds to override the animation to |

<a name="AnimationTimer+clearTimeOverride"></a>

### animationTimer.clearTimeOverride()
Clears the time override so the running clock is used again.

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="AnimationTimer+elapsedSec"></a>

### animationTimer.elapsedSec()
Get the elapsed time in seconds

**Kind**: instance method of [<code>AnimationTimer</code>](#AnimationTimer)  
<a name="ResourceLoader"></a>

## ResourceLoader
ResourceLoader can be used to load resources for the GltfState
that are then used to display the loaded data with GltfView

**Kind**: global class  

* [ResourceLoader](#ResourceLoader)
    * [new ResourceLoader(view, libPath)](#new_ResourceLoader_new)
    * [.loadGltf(gltfFile, [externalFiles], allowResourceAbsolutePath)](#ResourceLoader+loadGltf) ⇒ <code>Promise</code>
    * [.buildDocument()](#ResourceLoader+buildDocument)
    * [.loadThumbnail(gltfFile, [externalFiles])](#ResourceLoader+loadThumbnail) ⇒ <code>Promise.&lt;(Object\|undefined)&gt;</code>
    * [.exportGlb(gltfFile, [externalFiles])](#ResourceLoader+exportGlb) ⇒ <code>Promise.&lt;Uint8Array&gt;</code>
    * [.loadEnvironment(environmentFile, [lutFiles])](#ResourceLoader+loadEnvironment) ⇒ <code>Promise</code>
    * [.initKtxLib([externalKtxLib])](#ResourceLoader+initKtxLib)
    * [.initDracoLib([externalDracoLib])](#ResourceLoader+initDracoLib) ⇒ <code>Promise</code>

<a name="new_ResourceLoader_new"></a>

### new ResourceLoader(view, libPath)
ResourceLoader class that provides an interface to load resources into
the view. Typically this is created with GltfView.createResourceLoader()
You cannot share resource loaders between GltfViews as some of the resources
are allocated directly on the WebGl2 Context


| Param | Type | Default | Description |
| --- | --- | --- | --- |
| view | <code>Object</code> |  | the GltfView for which the resources are loaded |
| libPath | <code>String</code> | <code>./libs/</code> | path to the lib folder. This can be used to find the WASM files if sample viewer is repackaged |

<a name="ResourceLoader+loadGltf"></a>

### resourceLoader.loadGltf(gltfFile, [externalFiles], allowResourceAbsolutePath) ⇒ <code>Promise</code>
loadGltf asynchroneously and create resources for rendering

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
**Returns**: <code>Promise</code> - a promise that fulfills when the gltf file was loaded  

| Param | Type | Default | Description |
| --- | --- | --- | --- |
| gltfFile | <code>String</code> \| <code>ArrayBuffer</code> \| <code>File</code> |  | the .gltf or .glb file either as path or as preloaded resource. In node.js environments, only ArrayBuffer types are accepted. |
| [externalFiles] | <code>Array.&lt;File&gt;</code> |  | additional files containing resources that are referenced in the gltf |
| allowResourceAbsolutePath | <code>Boolean</code> | <code>true</code> | whether to allow absolute paths for images/buffers. |

<a name="ResourceLoader+buildDocument"></a>

### resourceLoader.buildDocument()
Parses one glTF document, loads its resources, then recurses into the assets it
references. Buffers have to land before the recursion, because a referenced asset
may live in a bufferView of this one.

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
<a name="ResourceLoader+loadThumbnail"></a>

### resourceLoader.loadThumbnail(gltfFile, [externalFiles]) ⇒ <code>Promise.&lt;(Object\|undefined)&gt;</code>
loadThumbnail reads only the `asset.thumbnail` image of a glTF 2.1 asset, without
building a glTF document or touching WebGL. Use it to preview an asset cheaply.

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
**Returns**: <code>Promise.&lt;(Object\|undefined)&gt;</code> - `{ url, mimeType }`, or undefined when the
  asset declares no thumbnail. The caller owns `url` and must revoke it.  

| Param | Type | Description |
| --- | --- | --- |
| gltfFile | <code>String</code> \| <code>ArrayBuffer</code> \| <code>File</code> \| <code>Array</code> | the .gltf or .glb file |
| [externalFiles] | <code>Array.&lt;File&gt;</code> | files accompanying a dropped asset |

<a name="ResourceLoader+exportGlb"></a>

### resourceLoader.exportGlb(gltfFile, [externalFiles]) ⇒ <code>Promise.&lt;Uint8Array&gt;</code>
exportGlb packs an asset and every file it references into a single GLB, reading
the source again rather than the loaded document. External assets are packed
recursively and embedded. glTF 2.1 assets are written as GLB version 3, glTF 2.0
assets as GLB version 2.

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
**Returns**: <code>Promise.&lt;Uint8Array&gt;</code> - the GLB file  

| Param | Type | Description |
| --- | --- | --- |
| gltfFile | <code>String</code> \| <code>ArrayBuffer</code> \| <code>File</code> \| <code>Array</code> | the .gltf or .glb file, in   the same form as passed to loadGltf |
| [externalFiles] | <code>Array.&lt;File&gt;</code> | files accompanying a dropped asset |

<a name="ResourceLoader+loadEnvironment"></a>

### resourceLoader.loadEnvironment(environmentFile, [lutFiles]) ⇒ <code>Promise</code>
loadEnvironment asynchroneously, run IBL sampling and create resources for rendering

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
**Returns**: <code>Promise</code> - a promise that fulfills when the environment file was loaded  

| Param | Type | Description |
| --- | --- | --- |
| environmentFile | <code>String</code> \| <code>ArrayBuffer</code> \| <code>File</code> | the .hdr file either as path or resource |
| [lutFiles] | <code>Object</code> | object containing paths or resources for the environment look up textures. Keys are lut_sheen_E_file |

<a name="ResourceLoader+initKtxLib"></a>

### resourceLoader.initKtxLib([externalKtxLib])
initKtxLib must be called before loading gltf files with ktx2 assets

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  

| Param | Type | Description |
| --- | --- | --- |
| [externalKtxLib] | <code>Object</code> | external ktx library (for example from a CDN) |

<a name="ResourceLoader+initDracoLib"></a>

### resourceLoader.initDracoLib([externalDracoLib]) ⇒ <code>Promise</code>
initDracoLib must be called before loading gltf files with draco meshes

**Kind**: instance method of [<code>ResourceLoader</code>](#ResourceLoader)  
**Returns**: <code>Promise</code> - a promise that fulfills once the draco decoder is usable  

| Param | Type | Description |
| --- | --- | --- |
| [externalDracoLib] | <code>\*</code> | external draco library (for example from a CDN) |

<a name="UserCamera"></a>

## UserCamera
**Kind**: global class  

* [UserCamera](#UserCamera)
    * [new UserCamera()](#new_UserCamera_new)
    * [.setVerticalFoV(yfov)](#UserCamera+setVerticalFoV)
    * [.getPosition()](#UserCamera+getPosition)
    * [.getRotation()](#UserCamera+getRotation)
    * [.getLookDirection()](#UserCamera+getLookDirection)
    * [.getTarget()](#UserCamera+getTarget)
    * [.lookAt(from, to)](#UserCamera+lookAt)
    * [.setPosition(position)](#UserCamera+setPosition)
    * [.setTarget(target)](#UserCamera+setTarget)
    * [.setRotation(yaw, pitch)](#UserCamera+setRotation)
    * [.setDistanceFromTarget(distance, target)](#UserCamera+setDistanceFromTarget)
    * [.zoomBy(value)](#UserCamera+zoomBy)
    * [.orbit(x, y)](#UserCamera+orbit)
    * [.pan(x, y)](#UserCamera+pan)
    * [.resetView(gltf, sceneIndex)](#UserCamera+resetView)
    * [.fitViewToScene(gltf, sceneIndex)](#UserCamera+fitViewToScene)

<a name="new_UserCamera_new"></a>

### new UserCamera()
Create a new user camera.

<a name="UserCamera+setVerticalFoV"></a>

### userCamera.setVerticalFoV(yfov)
Sets the vertical FoV of the user camera.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| yfov | <code>number</code> | 

<a name="UserCamera+getPosition"></a>

### userCamera.getPosition()
Returns the current position of the user camera as a vec3.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  
<a name="UserCamera+getRotation"></a>

### userCamera.getRotation()
Returns the current rotation of the user camera as quat.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  
<a name="UserCamera+getLookDirection"></a>

### userCamera.getLookDirection()
Returns the normalized direction the user camera looks at as vec3.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  
<a name="UserCamera+getTarget"></a>

### userCamera.getTarget()
Returns the current target the camera looks at as vec3.
This multiplies the viewing direction with the distance.
For distance 0 the normalized viewing direction is used.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  
<a name="UserCamera+lookAt"></a>

### userCamera.lookAt(from, to)
Look from user camera to target.
This changes the transformation of the user camera.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| from | <code>vec3</code> | 
| to | <code>vec3</code> | 

<a name="UserCamera+setPosition"></a>

### userCamera.setPosition(position)
Sets the position of the user camera.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| position | <code>vec3</code> | 

<a name="UserCamera+setTarget"></a>

### userCamera.setTarget(target)
This rotates the user camera towards the target and sets the position of the user camera
according to the current distance.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| target | <code>vec3</code> | 

<a name="UserCamera+setRotation"></a>

### userCamera.setRotation(yaw, pitch)
Sets the rotation of the camera.
Yaw and pitch in euler angles (degrees).

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| yaw | <code>number</code> | 
| pitch | <code>number</code> | 

<a name="UserCamera+setDistanceFromTarget"></a>

### userCamera.setDistanceFromTarget(distance, target)
Transforms the user camera to look at a target from a specfic distance using the current rotation.
This will only change the position of the user camera, not the rotation.
Use this function to set the distance.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| distance | <code>number</code> | 
| target | <code>vec3</code> | 

<a name="UserCamera+zoomBy"></a>

### userCamera.zoomBy(value)
Zoom exponentially according to this.zoomFactor and this.zoomExponent.
The default zoomFactor provides good zoom speed for values from [-1,1].

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| value | <code>number</code> | 

<a name="UserCamera+orbit"></a>

### userCamera.orbit(x, y)
Orbit around the target.
x and y should be in radient and are added to the current rotation.
The rotation around the x-axis is limited to 180 degree.
The axes are inverted: e.g. if y is positive the camera will look further down.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| x | <code>number</code> | 
| y | <code>number</code> | 

<a name="UserCamera+pan"></a>

### userCamera.pan(x, y)
Pan the user camera.
The axes are inverted: e.g. if y is positive the camera will move down.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| x | <code>number</code> | 
| y | <code>number</code> | 

<a name="UserCamera+resetView"></a>

### userCamera.resetView(gltf, sceneIndex)
Calculates a camera position which looks at the center of the scene from an appropriate distance.
This calculates near and far plane as well.

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| gltf | <code>Gltf</code> | 
| sceneIndex | <code>number</code> | 

<a name="UserCamera+fitViewToScene"></a>

### userCamera.fitViewToScene(gltf, sceneIndex)
Fit view to updated canvas size without changing rotation if distance is incorrect

**Kind**: instance method of [<code>UserCamera</code>](#UserCamera)  

| Param | Type |
| --- | --- |
| gltf | <code>Gltf</code> | 
| sceneIndex | <code>number</code> | 

<a name="GraphController"></a>

## GraphController
A controller for managing KHR_interactivity graphs in a glTF scene.

**Kind**: global class  

* [GraphController](#GraphController)
    * [.initializeGraphs(state)](#GraphController+initializeGraphs)
    * [.loadGraph(graphIndex)](#GraphController+loadGraph) ⇒ <code>Array</code>
    * [.stopGraphEngine()](#GraphController+stopGraphEngine)
    * [.pauseGraph()](#GraphController+pauseGraph)
    * [.resumeGraph()](#GraphController+resumeGraph)
    * [.resetGraph()](#GraphController+resetGraph)
    * [.dispatchEvent(eventName, data)](#GraphController+dispatchEvent)
    * [.dispatchEventOn(source, eventName, data)](#GraphController+dispatchEventOn)
    * [.customEventGroups()](#GraphController+customEventGroups)
    * [.hasSelectListeners()](#GraphController+hasSelectListeners) ⇒ <code>boolean</code>
    * [.hasSelectListener(node)](#GraphController+hasSelectListener)
    * [.addCustomEventListener(eventName, callback)](#GraphController+addCustomEventListener)
    * [.clearCustomEventListeners()](#GraphController+clearCustomEventListeners)

<a name="GraphController+initializeGraphs"></a>

### graphController.initializeGraphs(state)
Initialize the graph controller with the given state.
This needs to be called every time a glTF assets is loaded.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  

| Param | Type | Description |
| --- | --- | --- |
| state | [<code>GltfState</code>](#GltfState) | The state of the application. |

<a name="GraphController+loadGraph"></a>

### graphController.loadGraph(graphIndex) ⇒ <code>Array</code>
Loads the specified graph. Resets the engine. Starts playing if this.playing is true.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
**Returns**: <code>Array</code> - An array of custom events defined in the graph.  

| Param | Type |
| --- | --- |
| graphIndex | <code>number</code> | 

<a name="GraphController+stopGraphEngine"></a>

### graphController.stopGraphEngine()
Stops the graph engine.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+pauseGraph"></a>

### graphController.pauseGraph()
Pauses the currently playing graph.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+resumeGraph"></a>

### graphController.resumeGraph()
Resumes the currently paused graph.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+resetGraph"></a>

### graphController.resetGraph()
Resets the current graph and the custom-event throw counters.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+dispatchEvent"></a>

### graphController.dispatchEvent(eventName, data)
Dispatches an event to the behavior engine.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  

| Param | Type |
| --- | --- |
| eventName | <code>string</code> | 
| data | <code>\*</code> | 

<a name="GraphController+dispatchEventOn"></a>

### graphController.dispatchEventOn(source, eventName, data)
Dispatches a custom event to one graph. `source` is the `source` of the
group that lists the event (see `customEventGroups`): undefined for the
root document, otherwise an external asset instance. Assets are identified
by position rather than name because names are optional and the same asset
can be instantiated more than once. The event id must be one that graph
declares.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  

| Param | Type |
| --- | --- |
| source | <code>number</code> \| <code>undefined</code> | 
| eventName | <code>string</code> | 
| data | <code>\*</code> | 

<a name="GraphController+customEventGroups"></a>

### graphController.customEventGroups()
The custom events across every graph, grouped by the graph that declares
them. `source` identifies the group (pass it to `dispatchEventOn`): it is
undefined for the root document and a number for each external asset
instance. `asset` is the instance's display name, undefined for the root
document; it is not unique. Each event carries its current throw count.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+hasSelectListeners"></a>

### graphController.hasSelectListeners() ⇒ <code>boolean</code>
Whether any running graph listens for a node being selected, in the root
document or in an instantiated external asset.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="GraphController+hasSelectListener"></a>

### graphController.hasSelectListener(node)
True when a node drives an interactivity select listener (`event/onSelect`).
The viewer uses this to show a pointer cursor and to skip the
focus-on-double-click for interactive nodes.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  

| Param | Type |
| --- | --- |
| node | <code>object</code> \| <code>undefined</code> | 

<a name="GraphController+addCustomEventListener"></a>

### graphController.addCustomEventListener(eventName, callback)
Adds a custom event listener to the decorator.
Khronos test assets use test/onStart, test/onFail and test/onSuccess.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  

| Param | Type |
| --- | --- |
| eventName | <code>string</code> | 
| callback | <code>function</code> | 

<a name="GraphController+clearCustomEventListeners"></a>

### graphController.clearCustomEventListeners()
Clears all custom event listeners from the decorator.

**Kind**: instance method of [<code>GraphController</code>](#GraphController)  
<a name="PhysicsController"></a>

## PhysicsController
Controller for managing the physics simulation of a glTF scene.

**Kind**: global class  

* [PhysicsController](#PhysicsController)
    * [.initializeEngine(engine)](#PhysicsController+initializeEngine)
    * [.getEngineVersion()](#PhysicsController+getEngineVersion) ⇒ <code>string</code> \| <code>undefined</code>
    * [.loadScene(state, sceneIndex)](#PhysicsController+loadScene)
    * [.resetScene()](#PhysicsController+resetScene)
    * [.setPhysicsEnabled(state, enabled)](#PhysicsController+setPhysicsEnabled)
    * [.resumeSimulation()](#PhysicsController+resumeSimulation)
    * [.pauseSimulation()](#PhysicsController+pauseSimulation)
    * [.simulateStep(state, deltaTime)](#PhysicsController+simulateStep)
    * [.enableDebugColliders(enable)](#PhysicsController+enableDebugColliders)
    * [.enableDebugJoints(enable)](#PhysicsController+enableDebugJoints)
    * [.applyImpulse(nodeIndex, linearImpulse, angularImpulse)](#PhysicsController+applyImpulse)
    * [.applyPointImpulse(nodeIndex, impulse, position)](#PhysicsController+applyPointImpulse)
    * [.rayCast(rayStart, rayEnd)](#PhysicsController+rayCast) ⇒ <code>Object</code>

<a name="PhysicsController+initializeEngine"></a>

### physicsController.initializeEngine(engine)
Initializes the physics engine. This must be called before loading any scenes.
Currently, only "NvidiaPhysX" is supported.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| engine | <code>string</code> | 

<a name="PhysicsController+getEngineVersion"></a>

### physicsController.getEngineVersion() ⇒ <code>string</code> \| <code>undefined</code>
Returns the version string of the initialized physics engine, or undefined
if the engine has not been initialized yet.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  
<a name="PhysicsController+loadScene"></a>

### physicsController.loadScene(state, sceneIndex)
Resets the current physics state and loads the physics data for a given scene and initializes the physics simulation.
The first two frames of the simulation are skipped to allow the physics engine to initialize before applying any physics updates.
Resets all dirty flags.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| state | [<code>GltfState</code>](#GltfState) | 
| sceneIndex | <code>number</code> | 

<a name="PhysicsController+resetScene"></a>

### physicsController.resetScene()
Resets the current physics state and snaps simulated nodes back to their
authored transforms.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  
<a name="PhysicsController+setPhysicsEnabled"></a>

### physicsController.setPhysicsEnabled(state, enabled)
Enables or disables physics as a whole.

Disabling pauses the simulation, tears it down and snaps any simulated
nodes back to their authored transforms. Enabling rebuilds the simulation
for the current scene.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| state | [<code>GltfState</code>](#GltfState) | 
| enabled | <code>boolean</code> | 

<a name="PhysicsController+resumeSimulation"></a>

### physicsController.resumeSimulation()
Resumes the physics simulation if it was paused. If the simulation is not paused, this function does nothing.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  
<a name="PhysicsController+pauseSimulation"></a>

### physicsController.pauseSimulation()
Pauses the physics simulation. If the simulation is already paused, this function does nothing.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  
<a name="PhysicsController+simulateStep"></a>

### physicsController.simulateStep(state, deltaTime)
Simulates a single step of the physics simulation,
if the initial loading is done.
A step will only be simulated if enough time has passed since the last simulated step,
based on the configured simulation step time.
Can also be used to manually advance the simulation when it is paused.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| state | [<code>GltfState</code>](#GltfState) | 
| deltaTime | <code>number</code> | 

<a name="PhysicsController+enableDebugColliders"></a>

### physicsController.enableDebugColliders(enable)
Enable debug visualization of physics colliders.
The exact visualization depends on the physics engine implementation.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| enable | <code>boolean</code> | 

<a name="PhysicsController+enableDebugJoints"></a>

### physicsController.enableDebugJoints(enable)
Enable debug visualization of physics joints.
The exact visualization depends on the physics engine implementation.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type |
| --- | --- |
| enable | <code>boolean</code> | 

<a name="PhysicsController+applyImpulse"></a>

### physicsController.applyImpulse(nodeIndex, linearImpulse, angularImpulse)
Applies a linear and/or angular impulse to the actor associated with the given node.
An impulse causes an instantaneous change in the actor's velocity proportional to its mass.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type | Description |
| --- | --- | --- |
| nodeIndex | <code>number</code> | glTF node index of the target dynamic actor. |
| linearImpulse | <code>vec3</code> | Impulse vector applied to the center of mass, in world space (kg⋅m/s). |
| angularImpulse | <code>vec3</code> | Angular impulse vector applied around the center of mass, in world space (kg⋅m²/s). |

<a name="PhysicsController+applyPointImpulse"></a>

### physicsController.applyPointImpulse(nodeIndex, impulse, position)
Applies a linear impulse to the actor associated with the given node at a specific world-space position.
Applying the impulse off-center will also induce a torque on the actor.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  

| Param | Type | Description |
| --- | --- | --- |
| nodeIndex | <code>number</code> | glTF node index of the target dynamic actor. |
| impulse | <code>vec3</code> | Impulse vector to apply, in world space (kg⋅m/s). |
| position | <code>vec3</code> | World-space position at which the impulse is applied. |

<a name="PhysicsController+rayCast"></a>

### physicsController.rayCast(rayStart, rayEnd) ⇒ <code>Object</code>
Performs a ray-cast between two world-space points and returns information
about the first shape hit.

**Kind**: instance method of [<code>PhysicsController</code>](#PhysicsController)  
**Returns**: <code>Object</code> - An object containing the index of the hit node (`-1` on miss), the normalised
  hit fraction along the ray, and the surface normal at the hit point.  

| Param | Type | Description |
| --- | --- | --- |
| rayStart | <code>Array.&lt;number&gt;</code> | World-space ray origin as `[x, y, z]`. |
| rayEnd | <code>Array.&lt;number&gt;</code> | World-space ray terminus as `[x, y, z]`. |

<a name="ResourceLoaderUtils"></a>

## ResourceLoaderUtils
Utility class providing static helper methods for resource loading operations,
such as extracting file extensions, resolving folder paths, normalizing relative
paths, and detecting absolute URLs.

**Kind**: global class  

* [ResourceLoaderUtils](#ResourceLoaderUtils)
    * [.getExtension(filename)](#ResourceLoaderUtils.getExtension) ⇒ <code>string</code> \| <code>undefined</code>
    * [.getContainingFolder(filePath)](#ResourceLoaderUtils.getContainingFolder) ⇒ <code>string</code>
    * [.cleanRelativePath(relativePath)](#ResourceLoaderUtils.cleanRelativePath) ⇒ <code>string</code>
    * [.isAbsoluteUrl(url)](#ResourceLoaderUtils.isAbsoluteUrl) ⇒ <code>boolean</code>

<a name="ResourceLoaderUtils.getExtension"></a>

### ResourceLoaderUtils.getExtension(filename) ⇒ <code>string</code> \| <code>undefined</code>
Extracts the file extension from a filename.

**Kind**: static method of [<code>ResourceLoaderUtils</code>](#ResourceLoaderUtils)  
**Returns**: <code>string</code> \| <code>undefined</code> - The lowercase file extension (without the leading dot),
  or `undefined` if the filename has no extension.  

| Param | Type | Description |
| --- | --- | --- |
| filename | <code>string</code> | The filename or path to extract the extension from. |

<a name="ResourceLoaderUtils.getContainingFolder"></a>

### ResourceLoaderUtils.getContainingFolder(filePath) ⇒ <code>string</code>
Returns the directory portion of a file path, including the trailing slash.

**Kind**: static method of [<code>ResourceLoaderUtils</code>](#ResourceLoaderUtils)  
**Returns**: <code>string</code> - The path up to and including the last `/`, or an empty string
  if no `/` is present.  

| Param | Type | Description |
| --- | --- | --- |
| filePath | <code>string</code> | The full file path. |

<a name="ResourceLoaderUtils.cleanRelativePath"></a>

### ResourceLoaderUtils.cleanRelativePath(relativePath) ⇒ <code>string</code>
Normalizes a relative URL path by resolving `.` and `..` segments.
- Strips a leading `./` prefix.
- Collapses `/./` sequences to `/`.
- Resolves `/../` sequences by removing the preceding path segment.

**Kind**: static method of [<code>ResourceLoaderUtils</code>](#ResourceLoaderUtils)  
**Returns**: <code>string</code> - The normalized path with dot segments resolved.  

| Param | Type | Description |
| --- | --- | --- |
| relativePath | <code>string</code> | The relative path to clean. |

<a name="ResourceLoaderUtils.isAbsoluteUrl"></a>

### ResourceLoaderUtils.isAbsoluteUrl(url) ⇒ <code>boolean</code>
Determines whether a URL is absolute (i.e. contains a scheme such as `http:` or `data:`).
A URL is considered absolute when it contains a `:` that appears before any `/`.

**Kind**: static method of [<code>ResourceLoaderUtils</code>](#ResourceLoaderUtils)  
**Returns**: <code>boolean</code> - `true` if the URL is absolute, `false` otherwise.  

| Param | Type | Description |
| --- | --- | --- |
| url | <code>string</code> | The URL string to test. |

