# Builds vendor/anatomy/body.glb from BodyParts3D STL files (CC BY-SA 2.1 JP, see vendor/anatomy/LICENSE.txt).
# 1. Get the STL files: git clone https://github.com/Kevin-Mattheus-Moerman/BodyParts3D (assets/BodyParts3D_data/stl).
# 2. groups.json maps each group name to its FMA ids (made from conventional_part_of.txt / composite_parts.txt).
# 3. pip install trimesh fast-simplification numpy; python3 tools/build-anatomy.py
# 4. npx gltfpack@0.22.0 -i body_raw.glb -o vendor/anatomy/body.glb -cc -kn
import json, numpy as np, trimesh, fast_simplification, sys
D='bp3d/assets/BodyParts3D_data/stl/'
G=json.load(open('tools/anatomy-groups.json'))
target={"skin":30000,"heart":7000,"liver":4000,"pancreas":2000,"kidneys":3000,"lungs":5000,"arteries":5000,"veins":4000,"skeleton":45000,"thyroidcart":600}
R=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
scene=trimesh.Scene()
tot=0
for g,ids in G.items():
    parts=[trimesh.load(D+i+'.stl') for i in ids]
    raw=sum(len(p.faces) for p in parts)
    out=[]
    for p in parts:
        p.merge_vertices()
        n=max(60,int(target[g]*len(p.faces)/raw))
        if len(p.faces)>n:
            v,f=fast_simplification.simplify(p.vertices.astype(np.float32),p.faces.astype(np.int32),target_count=n)
            p=trimesh.Trimesh(v,f)
        out.append(p)
    m=trimesh.util.concatenate(out)
    m.vertices=(m.vertices@R.T)/1000.0
    m.vertices[:,0]-=0.0; m.vertices[:,2]-=0.082  # centre front-to-back on the skin
    m.merge_vertices(); _=m.vertex_normals;
    tot+=len(m.faces); print(g,len(ids),raw,'->',len(m.faces))
    scene.add_geometry(m,node_name=g,geom_name=g)
open('body_raw.glb','wb').write(trimesh.exchange.gltf.export_glb(scene,include_normals=True)); print('faces',tot)
