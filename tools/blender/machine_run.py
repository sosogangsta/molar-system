# Rebuild the whole Machine kit in the open Blender scene (does NOT save the .blend, only touches the
# 'Machine' collection) and re-export machine.glb + machine.json.
#   exec(open('/Volumes/KNO0002/GAME/3D_TEST/tools/blender/machine_run.py').read())
S = '/Volumes/KNO0002/GAME/3D_TEST/tools/blender/'
M = {'__name__': 'machine'}
for _f in ('machine_lib.py', 'machine_01.py', 'machine_02.py', 'machine_03.py', 'machine_04.py'):
    exec(compile(open(S + _f).read(), _f, 'exec'), M)


def run(names=None, export=True):
    M['build'](names)
    M['repark']()
    if export:
        M['export']()
        return M['write_json']()
    return M['verify'](names)[1]


if globals().get('__name__') != 'machine_noauto':
    run()
