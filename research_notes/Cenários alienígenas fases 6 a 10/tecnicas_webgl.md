# Técnicas WebGL/Three.js de baixo custo para cenários de bioma ricos (desktop e mobile)

Contexto do jogo: Three.js r18x, WebGL2, pipeline de pós com bloom HalfFloat, sombras dinâmicas só no desktop. Orçamento mobile da cena de cerco: cerca de 300k triângulos e 160 draw calls no total, com só cerca de 47k triângulos livres para o cenário; no máximo 40 texturas no mobile; cenário montado uma vez por fase.

Convenção destas notas: o que tem [fonte] foi lido na fonte (ou no trecho dela retornado pela busca). Os custos numéricos sem fonte estão em "Inferências" e são estimativas minhas a partir da aritmética de vértices e draw calls, não medições.

## 1. Quais técnicas dão mais ganho visual por draw call / triângulo no mobile WebGL?

### Takeaway
O maior ganho por draw call vem de instanciar (um `InstancedMesh` por geometria, 1 draw call para centenas ou milhares de cópias) e de colocar a "riqueza" no shader (vento, translucidez falsa, emissivo animado, neblina por altura, céu assado numa cubemap), que custa zero triângulos e zero draw calls extras. O que mais se deve evitar no mobile é preenchimento transparente sobreposto (cards de luz, partículas grandes, folhagem com alpha blend), porque o blending e o `discard` desligam as otimizações de remoção de overdraw das GPUs móveis.

### Cited Findings

**Instanciação e lotes**
- Regra prática do fórum: uma geometria, use `InstancedMesh`; de 2 a 4 geometrias, um `InstancedMesh` por geometria; muitas geometrias diferentes com o mesmo material, `BatchedMesh`. Os dois usam um material e um draw call — [How to choose between InstancedMesh and BatchedMesh? (discourse.threejs.org)](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)
- `BatchedMesh` usa multi-draw (extensão WEBGL_multi_draw) e `InstancedMesh` usa draw instanciado; segundo agargaro (autor do InstancedMesh2), o multi-draw "performs worse if you render a lot instances (more than 100k)", mas ajuda quando há muitas geometrias diferentes — [mesmo tópico](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)
- `BatchedMesh` tem `setVisibleAt` (o `InstancedMesh` não tem) e ordena opacos da frente para trás e transparentes de trás para frente — [mesmo tópico](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)
- Sem a extensão de multi-draw, o `BatchedMesh` cai para um laço de draws, então o ganho depende do hardware; um usuário relatou cerca de 20 FPS com `BatchedMesh` contra cerca de 60 FPS com malhas comuns numa cena Revit (piora após r166). Um dos participantes lembra que não há "nada mágico" no `BatchedMesh` e que uma malha estática mesclada à mão funciona bem se não precisar de culling/toggle — [Significant Performance Drop and High CPU Usage with BatchedMesh](https://discourse.threejs.org/t/significant-performance-drop-and-high-cpu-usage-with-batchedmesh/67324); [How to choose between...](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221); [docs BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html)
- Per-instance data: o `BatchedMesh` guarda dados por instância numa `DataTexture`, o `InstancedMesh` em `InstancedBufferAttribute`; um dev viu resultado pior que o esperado mesmo com menos draw calls — [How can I use DataTexture for BatchedMesh...](https://discourse.threejs.org/t/how-can-i-use-datatexture-for-batchedmesh-to-access-per-instance-data-in-shader/72996)

**LOD, impostores e billboards**
- Floresta de 200k árvores em three.js: InstancedMesh2 com BVH para frustum culling, mais dois LODs: malha simplificada com meshoptimizer de ~15 a 100 unidades e impostor octaédrico além de 100. O autor diz que a lib ainda precisa de trabalho — [A forest of octahedral impostors](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735); [Octahedral Impostors for three.js](https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318)
- InstancedMesh2 (`@three.ez/instanced-mesh`) acrescenta frustum culling por instância, raycast com BVH, ordenação, visibilidade, LOD (`addLOD` com limiar de distância) e skinning — [InstancedMesh2 (discourse)](https://discourse.threejs.org/t/three-ez-instancedmesh2-enhanced-instancedmesh-with-frustum-culling-fast-raycasting-bvh-sorting-visibility-management-lod-skinning-and-more/69344)
- Billboard instanciado: o vertex shader monta a base do billboard a partir da direção de visão em espaço de mundo e expande um quad unitário compartilhado; uma esfera de contorno explícita evita que árvores nas bordas sejam cortadas pelo frustum culling em ângulos rasantes — [Open world browser part 19: imposters (cinevva)](https://app.cinevva.com/blog/2026-05-04-open-world-browser-part-19-imposters); [billboard vertex shader for InstancedMesh](https://discourse.threejs.org/t/lookat-billboard-vertex-shader-for-instancedmesh-instances/86227)
- Paper clássico de florestas: desenhar cada árvore separadamente gera draw calls demais; usa billboards na faixa entre geometria cheia e impostores — [TU Wien, Rendering Forest Scenes (2006)](https://www.cg.tuwien.ac.at/research/publications/2006/G_P_06_RFS/G_P_06_RFS-Report.pdf)
- Grama em referência: al-ro desenha 100.000 cópias de um quad com `InstancedBufferGeometry` balançando ao vento — [al-ro grass](https://al-ro.github.io/projects/grass)

**Fill rate e overdraw em GPU móvel (Arm Mali)**
- Blending desliga otimizações importantes de remoção de overdraw (early Z/stencil, Forward Pixel Kill) — [Arm, Mali best practices / hidden surface removal](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus)
- `discard`, cobertura modificada no shader e alpha-to-coverage podem forçar late-Z, o que desliga FPK/EFPK/PFPK — [Arm community, subpasses / alpha blending / FPK](https://community.arm.com/support-forums/f/graphics-gaming-and-vr-forum/54421/subpasses-alpha-blending-fpk-early-zs/180742)
- Ordem recomendada: opacos primeiro (frente para trás), depois transparentes ordenados de trás para frente com depth test ligado e depth write desligado — [Arm, hidden surface removal](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus); [Arm, "It's just criminal" part 1](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/it-s-just-criminal-examples-of-performance-thrown-away-in-real-apps-part-1)
- Guia oficial: [Arm Mali Application Developer Best Practices](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/new-developer-guide-arm-mali-application-developer-best-practices) (a versão atual do guia não foi lida; os trechos acima são de posts de 2013-2017)

**Neblina por altura (custo zero em geometria)**
- Ground fog de alta performance em three.js: densidade só em função do Y de mundo, mais FBM multioitava para turbulência; funciona em malhas instanciadas; o autor relata 60 FPS estáveis num iPhone de seis anos com DPR limitado a 1.5; saídas antecipadas (acima do topo da neblina, fora do raio, atenuação zero); subir de 5 para 8 oitavas aumenta o custo por fragmento; patch só nos materiais que precisam reduz tempo de compilação. Um usuário relatou CPU alta quase travando o celular, sem causa identificada (o autor suspeitou das sombras) — [High-Performance Ground Fog for Games (Three.js)](https://discourse.threejs.org/t/high-performance-ground-fog-for-games-three-js/88522)

### Inferências
Ranking de "ganho visual por custo" para o orçamento de 47k triângulos / poucos draw calls (minha síntese das fontes acima):
1. **Céu em cubemap assado (planetas, anéis, nebulosa)**: 1 draw call, 12 triângulos, 1 textura; muda a leitura da fase inteira. Melhor relação de todas.
2. **Neblina por altura + cor de neblina casada com o céu**: 0 draw calls, 0 triângulos, só ALU por pixel; dá profundidade e esconde o fim do mapa e os pop-ins de LOD.
3. **Emissivo animado no shader (rachaduras de lava, veias pulsantes)** em malhas que já existem (chão, paredes): 0 draw calls extras; com o bloom HalfFloat já pago, o brilho "de graça" é enorme. Cuidado com NaN/Inf (seção 3).
4. **Props/vegetação instanciados com vento no vertex shader**: 1 draw call por tipo de geometria (no desktop, +1 por luz com sombra se `castShadow`). Com 47k triângulos: p. ex. 1.500 tufos cross-quad de 4 triângulos (6k), 300 arbustos de 60 tri (18k), 80 rochas de 150 tri (12k), 40 cogumelos/cristais de 200 tri (8k) = ~44k triângulos em 4 draw calls.
5. **Partículas de clima (cinza, esporos, neve) em volume preso à câmera**: 1 draw call; custo é fill rate, então pontos pequenos e poucos no mobile.
6. **Light shafts em cards aditivos**: 1 draw call instanciado, poucos triângulos, mas o overdraw transparente é o custo real; limitar a 4-8 cards grandes no mobile.
7. **God rays como pós** só no desktop (passe extra de tela, mesmo em baixa resolução).

Custo aproximado por técnica (estimativas minhas, por instância de técnica):

| Técnica | Draw calls | Triângulos | Fill rate / ALU | Fallback mobile |
|---|---|---|---|---|
| InstancedMesh por tipo | 1 por geometria (+1 por mapa de sombra no desktop) | N x tri da peça | opaco: barato | menos instâncias, LOD mais agressivo, sem sombra |
| BatchedMesh (muitas peças, 1 material) | 1 (multi-draw) ou N (fallback) | soma | igual | preferir 2-4 InstancedMesh, ou mesclar estático com `mergeGeometries` |
| Cross-quad (2 ou 3 planos cruzados) | 1 | 4-6 por tufo | alto se alpha test/blend e grande na tela | alpha test (não blend), tufos pequenos, menos densidade |
| Billboard / impostor | 1 | 2 por instância | igual ao cross-quad | só billboards simples, sem octaédrico |
| Vento no vertex shader | 0 | 0 | poucas instruções de vértice | amplitude menor, sem rajada FBM, 1 seno |
| SSS falso em folhas | 0 | 0 | ~5-10 instruções de fragmento | só wrap lighting, sem termo de costas |
| Neblina exp + altura | 0 | 0 | ~10 instruções de fragmento (+FBM opcional) | sem FBM, só exp(-y) |
| Light shaft (cards) | 1 | 2 por card | overdraw aditivo | 2-4 cards, fade por distância/ângulo |
| God rays pós | 1-3 passes de tela | 2 por passe | N amostras por pixel na meia/quarto de resolução | desligar |
| Partículas (Points ou quads instanciados) | 1 | 0 (Points) / 2 por quad | aditivo, sobreposto | menos partículas, tamanho menor |
| Chão molhado / poças | 0 (no material do chão) | 0 | roughness/albedo por máscara | só escurecer e baixar roughness, sem reflexo |
| Lava com noise fluindo | 0 (no material) | 0 | 2-4 amostras de noise | 1 amostra de textura de noise rolando |
| Parede orgânica pulsante | 0 | depende da subdivisão (deslocamento de vértice precisa de vértices) | barato | só emissivo pulsante, sem deslocamento |
| Skybox cubemap | 1 | 12 | 1 amostra | cubemap menor (512 ou 256 por face) |
| Splat de terreno | 0 extra (no chão) | 0 | 1 máscara + 3-4 amostras | 2 camadas, atlas, tiling menor |

### Gaps
- Não encontrei benchmark controlado InstancedMesh x BatchedMesh em GPU móvel; os números acima vêm de relatos no fórum.
- Não confirmei o suporte atual de WEBGL_multi_draw em Safari iOS e Chrome Android (2026); verificar em webglreport ou no próprio dispositivo antes de adotar `BatchedMesh` no mobile.
- Não encontrei dados medidos de overdraw em cross-quads no mobile WebGL; recomendo medir com o modo de visualização de overdraw do próprio jogo.

## 2. Snippets e exemplos comprovados (vento, SSS falso, partículas, neblina, luz, lava, céu, splat)

### Takeaway
Para tudo que precisa conviver com iluminação, sombra e neblina do Three.js, o caminho é patch com `onBeforeCompile` em `MeshStandardMaterial`/`MeshLambertMaterial`, lendo atributos por instância (`InstancedBufferAttribute`) para fase/escala e um uniform `uTime`. Para determinismo, todo valor aleatório (posições, fase de vento, tamanho de partícula) sai de um PRNG semeado na montagem da fase e vira atributo; o shader só usa `uTime` e hashes da posição/ID, nunca `Math.random`.

### Cited Findings

**Vento por instância**
- Guia de grama procedural: dados por lâmina (posição, rotação, variação de escala) em `InstancedBufferAttribute`; vento = fluxo global + rajadas + tremulação por lâmina, com o deslocamento escalado pela altura para manter a raiz fixa — [procedural grass threejs (skills.cat)](https://skills.cat/skills/ck42bb/procedural-grass-threejs)
- `onBeforeCompile` "encadeável" para ter uniforms por malha (o hook normal só pega uniforms uma vez); exemplo de plugin "grass in wind" — [Chainable onBeforeCompile + Uniforms per Mesh](https://discourse.threejs.org/t/chainable-onbeforecompile-uniforms-per-mesh/8905)
- InstancedUniformsMesh: `setUniformAt(name, index, value)` para uniform por instância, feito para materiais modificados com `onBeforeCompile` — [InstancedUniformsMesh](https://discourse.threejs.org/t/instanceduniformsmesh-set-shader-uniform-values-per-instance/22814)
- Exemplo simples de grama instanciada — [Simple instanced grass example](https://discourse.threejs.org/t/simple-instanced-grass-example/26694)

**Translucidez falsa (SSS)**
- Barré-Brisebois e Bouchard (GDC 2011, Frostbite 2 / Battlefield 3): termo de luz de costas dependente da vista, modulado por espessura local (AO invertido: fino = alto), com atenuação da luz e um offset ambiente, somado ao difuso. Os slides citam que, para folhagem, o caminho mais simples era iluminação de duas faces com atenuação — [EA Frostbite, Approximating Translucency](https://ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look); [slides (SlideShare)](https://es.slideshare.net/colinbb/colin-barrebrisebois-gdc-2011-approximating-translucency-for-a-fast-cheap-and-convincing-subsurfacescattering-look-7170855); [GPU Pro 2, pp. 173-184](https://www.gameenginegems.com/gemsdb/article.php?id=1111)

**Neblina**
- Neblina custom num `ShaderMaterial`: `UniformsLib.fog` no merge de uniforms, `#include <fog_vertex>` no vertex, `#include <fog_pars_fragment>` e `#include <fog_fragment>` no fragment, e `fog: true` — [gist wmcmurray](https://gist.github.com/wmcmurray/6696fc95f25bbd2401d72a74e9493261)
- Neblina por altura costuma ser feita trocando `ShaderChunk.fog_fragment`/`fog_pars_fragment` (global: afeta todos os materiais) ou por material com `onBeforeCompile`, adicionando um varying de posição de mundo — [Shader error fog height](https://discourse.threejs.org/t/shader-error-fog-height/38665); [Cheap misty effect](https://discourse.threejs.org/t/cheap-misty-effect/6153); [XZFog](https://discourse.threejs.org/t/xzfog-horizontal-distance-fog-for-three-js-top-down-isometric-games/87619)
- XZFog: patch por material em tempo de compilação, preserva `onBeforeCompile` já existente; neblina por distância horizontal pensada para jogos top-down/isométricos (relevante para câmera de tower defense) — [XZFog](https://discourse.threejs.org/t/xzfog-horizontal-distance-fog-for-three-js-top-down-isometric-games/87619)
- Casar a cor da neblina com o céu — [Matching fog color with the sky shader](https://discourse.threejs.org/t/matching-fog-color-with-the-sky-shader/52018)
- Ground fog: ruído com multiplicador 0..2 deixava a neblina "posterizada" (densidade sumia ou dobrava); a correção foi remapear o slider para cerca de ±5% — [High-Performance Ground Fog](https://discourse.threejs.org/t/high-performance-ground-fog-for-games-three-js/88522)

**Luz volumétrica**
- Técnica original: Kenny Mitchell, "Volumetric Light Scattering as a Post-Process", GPU Gems 3 cap. 13 (pós simples que dá efeito de espalhamento por sombras na atmosfera) — [GPU Gems 3 ch. 13](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch13.html); port em three.js: [gist wonglok](https://gist.github.com/wonglok/2bc240ae814b44f1dc359fd3350a87b6), [Andrew Berg (Medium)](https://medium.com/@andrew_b_berg/6e1850680a41)
- pmndrs `GodRaysEffect`: resolução controlável e blur que reduz aliasing — [GodRaysEffect docs](https://pmndrs.github.io/postprocessing/public/docs/class/src/effects/GodRaysEffect.js~GodRaysEffect.html)
- `GodraysNode` oficial (three-good-godrays): raymarch em tela, exige sombras ligadas e luz principal com sombra (logo não serve para o mobile deste jogo, que não tem sombra) — [threejs docs GodraysNode](https://threejs.org/docs/pages/GodraysNode.html); [three-good-godrays README](https://cdn.jsdelivr.net/npm/three-good-godrays@0.12.0/README.md)
- Rodar o efeito em resolução menor gera aliasing no upscale — [Volumetric lighting in WebGPU](https://discourse.threejs.org/t/volumetric-lighting-in-webgpu/87959)

**Partículas (chuva, neve, cinza, esporos)**
- Tutorial three.js de neve com 10.000 partículas animadas no shader, CPU livre — [Soledad Penadés, Rendering snow with shaders](https://soledadpenades.com/articles/three-js-tutorials/rendering-snow-with-shaders/)
- Volume preso à câmera é otimização de apresentação; fazer hash das células em espaço de mundo para que o movimento da câmera não faça a chuva "pular" de fase — [threejs rain, snow and wet surfaces SKILL (linegel)](https://raw.githubusercontent.com/linegel/threejs-complete-set-of-skill/main/threejs-rain-snow-and-wet-surfaces/SKILL.md)
- Partículas nascem numa caixa acima da câmera, caem com gravidade + vento e reciclam abaixo do chão — [procedural weather threejs](https://skills.sh/ck42bb/procedural-weather-threejs/procedural-weather)
- Volume que se repete em todas as direções (tiling) dá ilusão de muitas partículas — [Shader Particle Geometry (Creation Kit)](https://ck.uesp.net/wiki/Shader_Particle_Geometry); PlayCanvas gsplat-weather: volume centrado numa entidade (câmera) e "elongation" para virar risco de chuva — [gsplat-weather.mjs](https://app.unpkg.com/playcanvas@2.21.1/files/scripts/esm/gsplat/gsplat-weather.mjs)
- A física é o gargalo da chuva por partícula; GPGPU permite milhões — [Codrops, Tropical Particles Rain](https://tympanus.net/codrops/2021/03/17/tropical-particles-rain-animation-with-three-js)

**Chão molhado e poças**
- Poça barata: blend entre o albedo e uma cópia multiplicada por ~0,5 via máscara (cor de vértice), e roughness reduzida na mesma máscara; escurecer funciona melhor que tingir de azul — [Unreal answers, puddle](https://answers.unrealengine.com/questions/498324/view.html)
- Molhado também pode ganhar saturação; materiais não absorventes mudam principalmente na roughness — [Polycount discussion 154210](https://polycount.com/discussion/154210)
- Máscara de poça pelas áreas baixas do mapa de altura/parallax — [jMonkeyEngine puddle shader WIP](https://hub.jmonkeyengine.org/t/wip-video-puddle-shader-wet-ground-shader/17343); por textura de noise — [Godot Rain Puddles](https://godotshaders.com/shader/rain-puddles-v1/); Unity Shader Graph: poças procedurais só em superfícies planas viradas para cima, com máscara e normal — [Unity Production Ready Weather](https://docs.unity3d.com/Packages/com.unity.shadergraph@14.0/manual/Shader-Graph-Sample-Production-Ready-Weather.html)

**Lava e superfícies orgânicas**
- Domain warping: avaliar o padrão numa coordenada distorcida por outro fBm, f(p + fbm(p)), aninhável — [Inigo Quilez, Domain Warping](https://iquilezles.org/articles/warp); [Inigo Quilez, fBm](https://iquilezles.org/articles/fbm); [The Book of Shaders cap. 13](https://thebookofshaders.com/13/)

### Inferências
Receitas (código meu, montado a partir dos padrões das fontes; testar contra os chunks de r18x, porque nomes de chunk mudam entre versões).

**A. PRNG semeado (base de todo o determinismo)**
```js
// mulberry32: rápido, 32 bits, reprodutível
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(hashString(`phase-${phaseId}-flora`)); // uma semente por camada
```
Uma semente por camada (flora, rochas, partículas) para que acrescentar uma camada não mude as outras. No GPU, use hash da posição/ID (`fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453)` tem problema de precisão em mediump; prefira um hash inteiro em WebGL2, p. ex. PCG/`uint`).

**B. Vento com fase por instância (`MeshStandardMaterial` + `InstancedMesh`)**
```js
const phase = new Float32Array(count);
for (let i = 0; i < count; i++) phase[i] = rnd() * Math.PI * 2;
geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));

const uniforms = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.6, 0.2) } };
mat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aPhase; uniform float uTime; uniform vec2 uWind;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float h = clamp(position.y / 1.5, 0.0, 1.0);      // raiz fixa
      float sway = sin(uTime * 1.7 + aPhase) * 0.6 + sin(uTime * 3.1 + aPhase * 1.3) * 0.25;
      transformed.xz += uWind * sway * h * h;`);
};
mat.customProgramCacheKey = () => 'wind-v1';
```
- O deslocamento entra antes do `instanceMatrix` (está em espaço local da peça); se a instância for rotacionada, o vento gira junto. Para vento em espaço de mundo, aplique depois de `project_vertex` ou converta `uWind` com a inversa da rotação. Também precisa patchar `customDepthMaterial`/`customDistanceMaterial` no desktop, senão a sombra fica parada.
- `uTime` deve vir do relógio de simulação do jogo (o mesmo passo fixo que a lógica usa), não de `performance.now()`, para que replays/capturas sejam reproduzíveis.

**C. SSS falso nas folhas (wrap + costas)** — para `MeshLambertMaterial` ou `MeshStandardMaterial`, somar no final de `lights_fragment_end` ou depois de `<opaque_fragment>`:
```glsl
// wrap: difuso que "vaza" além do terminador
float wrap = 0.5;
float ndl = dot(normal, L);
float diffWrap = max((ndl + wrap) / (1.0 + wrap), 0.0);
// back-lighting estilo Barré-Brisebois
vec3 H = normalize(L + normal * uDistortion);
float back = pow(clamp(dot(V, -H), 0.0, 1.0), uPower) * uScale;
vec3 sss = uLeafTint * (back + uAmbient) * uThickness; // uThickness: canal de textura ou atributo
outgoingLight += sss * lightColor;
```
Com uma luz direcional principal, passar a direção do sol como uniform próprio é mais simples que iterar `directionalLights` do chunk. Custo ~10 instruções; no mobile, mantenha só o termo de costas com potência fixa (sem textura de espessura). Com `side: DoubleSide`, inverter a normal nas faces de trás (`gl_FrontFacing`).

**D. Neblina exponencial + altura** — substituir `#include <fog_fragment>` por material:
```glsl
#ifdef USE_FOG
  float dist = length(vWorldPos - cameraPosition);
  float fDist = 1.0 - exp(-fogDensity * fogDensity * dist * dist);   // FogExp2
  float fHeight = exp(-max(vWorldPos.y - uFogBase, 0.0) * uFogFalloff); // densa perto do chão
  float f = clamp(fDist * mix(uMinHeightFactor, 1.0, fHeight), 0.0, 1.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, f);
#endif
```
Precisa do varying `vWorldPos` no vertex (`(modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz` quando instanciado). Fallback mobile: sem FBM. Cor da neblina = cor do horizonte da cubemap de céu.

**E. Light shafts em cards** — um `InstancedMesh` de planos alongados com `MeshBasicMaterial` custom, `blending: AdditiveBlending`, `depthWrite: false`, `transparent: true`, gradiente procedural no shader (sem textura) e fade por `abs(dot(viewDir, cardNormal))` e pela distância à câmera para esconder a borda. Aditivo dispensa ordenação. Mobile: 2-4 cards, estreitos.

**F. Partículas em volume preso à câmera (determinístico)** — posições iniciais por PRNG num cubo de lado `B`, e no shader:
```glsl
vec3 p = aSeedPos + vec3(uWindXZ.x, -aFallSpeed, uWindXZ.y) * uTime;
p = mod(p - uCamPos + 0.5 * B, B) - 0.5 * B + uCamPos; // embrulha no cubo que segue a câmera
```
Assim a fase é função do mundo (não da câmera), como recomenda o guia linegel. `THREE.Points` = 1 vértice por partícula, mas o tamanho do ponto tem limite por GPU e não estica para risco de chuva; para chuva use quads instanciados alinhados à velocidade. Cinza/esporos: aditivo e pequenos; neve: alpha com textura circular procedural (`smoothstep` no `gl_PointCoord`) para não gastar textura.

**G. Lava com rachaduras** — máscara de rachadura (canal de textura ou Voronoi procedural) x noise fluindo com domain warping (Quilez): `n = fbm(uv*3. + fbm(uv*2. + uTime*0.05))`, `emissive = mix(cor escura, laranja, n) * crackMask * intensidade`. Mobile: trocar fBm por uma textura de noise 128x128 rolando em dois sentidos (2 amostras), que também é mais estável. Manter `emissive` limitado (ver NaN).

**H. Paredes orgânicas pulsantes** — no vertex, `transformed += normal * sin(uTime*1.2 + dot(position, vec3(0.7,0.3,0.5))*2.)*amp` e, no fragment, emissivo nas veias com o mesmo seno. Deslocamento só fica bonito com vértices suficientes; com orçamento de 47k, aplicar o deslocamento só em poucas peças de destaque e o pulso emissivo no resto. Normais não são recalculadas (sombreamento fica levemente errado; aceitável com amplitude pequena).

**I. Céu com planetas e anéis numa cubemap** — montar uma cena de céu (esfera com gradiente/estrelas, planeta com shader, anel como `RingGeometry` com alpha) e renderizar uma vez com `CubeCamera` + `WebGLCubeRenderTarget` na montagem da fase, então usar `scene.background = cubeRT.texture`. Custo em jogo: 1 textura (6 faces), 1 draw, zero ALU de planeta. Mobile: 512 por face. Alternativa: assar offline em PNG/KTX2 (custo de download em vez de custo de montagem). Atenção: com o bloom, um planeta/sol muito brilhante no céu assado em HalfFloat pode passar do limite (ver NaN). A cubemap também pode virar `scene.environment` via `PMREMGenerator` para dar reflexo coerente às poças (custa mais uma textura e um passo de PMREM na montagem).

**J. Splat de terreno e decais** — máscara RGBA de baixa resolução (256-512) com 4 pesos, 3-4 texturas de detalhe em atlas (uma textura só, para respeitar o limite de 40) amostradas com tiling; o peso pode ser misturado com altura ("height blend") para transições mais naturais. Decais de chão (cratera, gosma, queimadura): quads instanciados levemente acima do chão com `polygonOffset` ou `DecalGeometry` (do addons) para superfícies curvas, num atlas único. Poças (seção acima) entram como mais um canal da máscara.

### Gaps
- Não li o código do al-ro nem do linegel por inteiro; os snippets acima são meus e precisam de teste contra os nomes de chunk do r18x (`begin_vertex`, `fog_fragment`, `opaque_fragment`).
- Não encontrei um exemplo oficial threejs.org específico de neblina por altura nem de cubemap de céu com planetas; as receitas I e D são montagens a partir das APIs documentadas.
- Não abri os artigos de Ronja Böhringer, Three.js Journey nem 80.lv nesta rodada (limite de chamadas); as receitas não dependem deles.

## 3. Armadilhas que importam aqui (overdraw, ordenação de transparência, stall de compilação, NaN no bloom)

### Takeaway
As quatro armadilhas mais caras para este jogo: (1) overdraw de alpha blend e `discard` no mobile, que desliga a remoção de overdraw; (2) compilação de shader na primeira aparição de cada variante (`onBeforeCompile` cria programas novos), que trava o primeiro frame; (3) Inf/NaN em targets HalfFloat espalhados pelo bloom até preto total; (4) culling errado de instâncias deslocadas no vertex shader.

### Cited Findings
- Blending desliga early Z/FPK; `discard` e alpha-to-coverage podem forçar late-Z — [Arm hidden surface removal](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus); [Arm community FPK](https://community.arm.com/support-forums/f/graphics-gaming-and-vr-forum/54421/subpasses-alpha-blending-fpk-early-zs/180742)
- Discard, porém, é o único jeito de uma thread terminar cedo no FPK — [Arm community, fragment discarding](https://community.arm.com/support-forums/f/graphics-gaming-and-vr-forum/5114/how-efficient-is-fragment-discarding-for-large-amounts-of-triangle-overlap/16576)
- `renderer.compileAsync()` faz polling via KHR_parallel_shader_compile; sem a extensão, informa tudo como pronto na hora e perde o benefício — [three.js PR #19752](https://github.com/mrdoob/three.js/pull/19752)
- Mesmo com a extensão, `getUniformLocation` e draws antes de `COMPLETION_STATUS_KHR` ainda travam — [Khronos public_webgl](https://www.khronos.org/webgl/public-mailing-list/public_webgl/1904/msg00036.php)
- MDN marca KHR_parallel_shader_compile como disponibilidade limitada (não Baseline); um bug do WebKit relata que, embora reportada, shaders grandes ainda bloqueavam — [MDN KHR_parallel_shader_compile](https://developer.mozilla.org/docs/Web/API/KHR_parallel_shader_compile); [WebKit bug 251514](https://www2.webkit.org/show_bug.cgi?id=251514)
- Bloom não cria NaN/Inf, mas espalha um único pixel inválido pelos downsamples até cobrir a tela (documentação Unity HDRP, mesmo mecanismo de qualquer bloom em cadeia de mips) — [Unity HDRP, Propagating NaNs](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.0/manual/Post-Processing-Propagating-NaNs.html)
- Three.js usa HalfFloatType nos targets por padrão desde r153; bloom depende de valores acima de 1 (frequentemente com `toneMapped: false`) — [EffectComposer/UnrealBloomPass thread](https://discourse.threejs.org/t/effectcomposer-unrealbloompass-is-ruining-my-whole-render-thing/45253/2); [UnrealBloomPass docs](https://threejs.org/docs/pages/UnrealBloomPass.html)
- Relatos de manchas pretas móveis no bloom e de flashes de um frame (limiar do bloom x jitter de triângulos finos) — [Bloom produces moving black patches](https://discourse.threejs.org/t/bloom-produces-moving-black-patches/93028); [Single-frame lightning flashes](https://discourse.threejs.org/t/single-frame-lightning-flashes-on-a-lit-globe-bloom-threshold-x-sliver-triangle-jitter/94341)
- MSAA com HalfFloat e `samples: 4` deu canvas preto silencioso num caminho Intel/ANGLE — [mesmo conjunto de buscas; Bloom thread](https://discourse.threejs.org/t/bloom-produces-moving-black-patches/93028) (relato isolado, não confirmado em outro lugar)
- Billboards/impostores podem ser cortados pelo frustum culling nas bordas sem esfera de contorno explícita — [cinevva part 19](https://app.cinevva.com/blog/2026-05-04-open-world-browser-part-19-imposters)
- Trocar `ShaderChunk.fog_fragment` globalmente afeta todos os materiais; o texto dos chunks muda entre versões — [XZFog](https://discourse.threejs.org/t/xzfog-horizontal-distance-fog-for-three-js-top-down-isometric-games/87619); [Shader error fog height](https://discourse.threejs.org/t/shader-error-fog-height/38665)
- Usuário relatou CPU quase travando o celular com o ground fog; sem causa achada — [High-Performance Ground Fog](https://discourse.threejs.org/t/high-performance-ground-fog-for-games-three-js/88522)

### Inferências
- **Overdraw/ordenação**: preferir `alphaTest` (cutout) a `transparent` para folhagem, aceitando o custo do `discard`, mas manter os cards pequenos na tela; aditivo (`AdditiveBlending`, `depthWrite:false`) para partículas e shafts porque dispensa ordenação; `InstancedMesh` não ordena instâncias entre si, então transparência alpha-blend instanciada vai ter erros de ordem (aceitável para aditivo, ruim para alpha normal). No mobile, considerar alpha-to-coverage só se MSAA estiver ligado (mesma penalidade de late-Z).
- **Compilação**: cada combinação material x defines (sombra on/off, fog, instancing, `onBeforeCompile` diferente) é um programa. Como o cenário é montado uma vez por fase, chamar `await renderer.compileAsync(scene, camera)` na tela de carregamento/briefing da fase e só então liberar o jogo; dar `customProgramCacheKey` estável a cada patch para que materiais iguais compartilhem programa; reaproveitar um punhado de materiais de cenário entre fases em vez de criar variações. Lembrar que o pipeline de pós e os materiais de profundidade/sombra também compilam.
- **NaN/Inf no bloom HalfFloat** (máximo de half ≈ 65504): limitar emissivo no shader (`min(emissive, vec3(32.))`), evitar `pow(x, y)` com x negativo, `normalize(vec3(0))`, `log(0)`, divisão por zero em `(ndl+wrap)/(1+wrap)` se `wrap = -1`, e `sqrt` de negativo; somar `max(...,0.)` antes de `pow` no termo de costas do SSS; no último passe do pipeline, um "sanitize" barato (`if (any(isnan(c)) || any(isinf(c))) c = vec3(0.)`) antes do bloom localiza o problema. O jogo já tem histórico de cuidado com bloom; esse guarda deve ser regra para todo shader de cenário novo.
- **Culling**: `InstancedMesh` usa uma bounding sphere para todas as instâncias; após posicionar, chamar `computeBoundingSphere()` e aumentar o raio pela amplitude máxima do vento/pulso; vento grande sem isso faz o grupo inteiro sumir ao sair parcialmente da tela.
- **Determinismo**: nada de `Math.random` na montagem (PRNG semeado por fase e camada), tempo dos shaders vindo do relógio de simulação, e ordenar arrays de instâncias de forma estável (o orçamento de 47k pode ser verificado num teste que monta a fase e soma `geometry.index.count/3 * instanceCount`, igual ao estilo de testes de orçamento que o projeto já usa).
- **Texturas (limite 40)**: cada técnica acima foi escolhida para usar ruído procedural ou atlas; uma fase típica precisa de cubemap de céu (1), atlas de vegetação/props (1-2), máscara de splat (1), atlas de detalhe do chão (1), noise 128 (1) = 5-6 texturas novas.

### Gaps
- Não encontrei confirmação na documentação three.js de um caso específico "UnrealBloomPass + NaN = quadrados pretos"; o mecanismo vem da documentação Unity e de relatos do fórum.
- Não verifiquei se o r18x mudou o comportamento de `compileAsync` desde a PR #19752 nem o suporte atual de KHR_parallel_shader_compile no Safari iOS.
- Não encontrei medições publicadas do custo de `discard` vs blend em GPUs Adreno/Apple em WebGL; as recomendações de Arm são de Mali e de 2013-2017.
