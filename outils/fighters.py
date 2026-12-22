"""Les deux morphologies. Chaque boxeur = liste de cibles MakeHuman et poids."""
import mh
def both(v, l):
    for s in 'lr':
        for n, a in l: mh.add(v, f'armslegs/{s}-{n}', a)
def player(v):
    mh.macro(v, muscle=1, weight=.40, height=.56, ideal=1)
    both(v, [('upperarm-muscle-incr', .5), ('upperarm-shoulder-muscle-incr', .7), ('lowerarm-muscle-incr', .7), ('lowerleg-muscle-incr', .4), ('upperleg-muscle-incr', .3)])
    for n, a in [('torso/torso-muscle-dorsi-incr', .7), ('torso/torso-muscle-pectoral-incr', .5), ('torso/torso-vshape-incr', .4), ('neck/neck-scale-horiz-incr', .45), ('neck/neck-scale-depth-incr', .35),
                 ('chin/chin-width-incr', .25), ('head/head-square', .25)]: mh.add(v, n, a)
def rival(v):
    mh.macro(v, muscle=1, weight=.56, height=.66, ideal=.8, eth={'african': .75, 'caucasian': .25})
    both(v, [('upperarm-muscle-incr', .8), ('upperarm-shoulder-muscle-incr', .9), ('lowerarm-muscle-incr', .9), ('lowerleg-muscle-incr', .5), ('upperleg-muscle-incr', .4)])
    for n, a in [('torso/torso-muscle-dorsi-incr', .9), ('torso/torso-muscle-pectoral-incr', .8), ('torso/torso-vshape-incr', .3), ('neck/neck-scale-horiz-incr', .9), ('neck/neck-scale-depth-incr', .6),
                 ('chin/chin-width-incr', .5), ('head/head-square', .5)]: mh.add(v, n, a)
FIGHTERS = {'player': player, 'rival': rival}
