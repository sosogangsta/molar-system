import bpy, time, glob
# Paste into Blender's Python console (or exec this file) with S set to this folder.
S='/Volumes/KNO0002/GAME/3D_TEST/tools/blender/'
def run(ids, rev=None, cols=5):
    t=time.time()
    G={'__name__':'odd'}
    exec(compile(open(S+'odd_lib.py').read(), 'odd_lib.py', 'exec'), G)
    for f in sorted(glob.glob(S+'b[0-9][0-9].py')):
        exec(compile(open(f).read(), f.split('/')[-1], 'exec'), G)
    G['regrid']()
    G['build'](ids)
    names=G['review'](rev if rev is not None else ids, cols=cols)
    print('TARGETS', str(names).replace("'",'"'))
    print(round(time.time()-t,2),'s')
    return G
