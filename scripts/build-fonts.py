"""Builds the static Anek Latin subsets in assets/fonts from the variable font.

React Native cannot be relied on for font-stretch, so each width is its own
family. Needs fonttools in a virtualenv:
  python build-fonts.py "AnekLatin[wdth,wght].ttf" assets/fonts
Source: github.com/google/fonts/tree/main/ofl/aneklatin (OFL, see OFL.txt).
"""
import sys,os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
src,out=sys.argv[1:3]
INST=[('AnekLatin-Regular',100,400),('AnekLatin-Medium',100,550),('AnekLatin-SemiBold',100,650),('AnekLatin-Bold',100,700),('AnekLatinTitle-Bold',92,700),('AnekLatinFigure-Bold',88,700)]
rng=[(0x20,0x7e),(0xa0,0x24f),(0x2c6,0x2dd),(0x300,0x304),(0x306,0x30c),(0x327,0x328),(0x2010,0x2027),(0x202f,0x203a),(0x20a0,0x20bf),(0x2122,0x2122),(0x2190,0x2193),(0x2212,0x2212),(0x2248,0x2248),(0x2260,0x2265)]
U=[c for a,b in rng for c in range(a,b+1)]
SMALL=[c for a,b in [(0x20,0x7e),(0xa0,0xff),(0x2010,0x2027),(0x20a0,0x20bf),(0x2212,0x2212)] for c in range(a,b+1)]
def build(t):
    name,wd,wg=t
    U_=SMALL if name.startswith(('AnekLatinTitle','AnekLatinFigure')) else U
    f=instantiateVariableFont(TTFont(src),{'wdth':wd,'wght':wg})
    o=subset.Options(); o.layout_features=['kern','mark','mkmk','ccmp','locl','liga','calt','tnum','lnum','pnum']; o.hinting=False; o.name_IDs=['*']; o.notdef_outline=True
    s=subset.Subsetter(o); s.populate(unicodes=U_); s.subset(f)
    fam,sty=name.split('-')
    n=f['name']
    for i,v in ((1,name),(2,'Regular'),(3,name+';finly-subset'),(4,name),(6,name),(16,None),(17,None),(25,None)):
        n.removeNames(nameID=i)
        if v: n.setName(v,i,3,1,0x409)
    f['OS/2'].usWeightClass=400; f['OS/2'].fsSelection=(f['OS/2'].fsSelection&~0x21)|0x40; f['head'].macStyle=0
    p=os.path.join(out,name+'.ttf'); f.save(p); sz=os.path.getsize(p)
    g=TTFont(p); cm=g.getBestCmap(); hm=g['hmtx']; h=g['hhea']
    print(name,sz,len(cm),'missing:',[c for c in '₹$€£×−–—…“”‘’•·→' if ord(c) not in cm],'digits',{hm[cm[ord(d)]][0] for d in '0123456789'}, 'upm',g['head'].unitsPerEm,h.ascent,h.descent,h.lineGap,'tnum','tnum' in {r.FeatureTag for r in g['GSUB'].table.FeatureList.FeatureRecord} if 'GSUB' in g else None)
    return sz
from multiprocessing import Pool
if __name__=='__main__':
    with Pool(3) as p: print('total',sum(p.map(build,INST)))
