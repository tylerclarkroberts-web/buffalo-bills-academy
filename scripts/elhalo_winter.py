"""December cast. Build with Blender's el-halo-cast.py -- --winter /path/to/mrgrinch."""
from math import sin, cos, pi, tau
from elhalo_mesh import Model, tint

ink = (.014,.009,.02)
coal = (.027,.031,.053)
red = (.74,.012,.036)
wine = (.27,.009,.036)
fir = (.006,.21,.081)
jade = (.012,.49,.22)
gold = (1,.53,.064)
brass = (.56,.23,.037)
ivory = (1,.88,.63)
white = (.99,.993,1)
ice = (.52,.81,1)
blue = (.047,.14,.36)
skin = (.92,.47,.24)
rose = (.94,.194,.105)
ginger = (.50,.177,.048)
brown = (.213,.053,.015)
steel = (.21,.286,.37)
sides = (-1,1)


def piping(m,y,r,d,c,dy=.035):
    m.lathe(0,0,[(y,r,d),(y+dy,r,d)],c,16)


def fur(m,y,w,d,size,shade=white,n=14):
    for i in range(n):
        a=tau*i/n
        m.oval(w*sin(a),y+.014*cos(3*a),d*cos(a),size,size*.92,size*.94,
               tint(shade,1-.08*(i%3)),6,True)


def bell(m,x,y,z,r):
    m.oval(x,y,z,r,r,r,gold,7)
    m.lathe(x,z,[(y-r*.51,r*1.12,r*1.12),(y-r*.08,r*.99,r*.99)],brass,8,True)
    m.oval(x,y-r*.74,z-r*.7,r*.2,r*.29,r*.2,ink,4,True)


def garland(m,x,y,z,r):
    for s in sides:
        m.panel([(x,y,z),(x+s*r*.62,y+.7*r,z+.017),(x+s*r*1.6,y+.94*r,z+.038),
                 (x+s*r*1.27,y+.18*r,z+.024),(x+s*r*1.53,y-.19*r,z+.015)],jade)
    for dx,dy in [(-.31,.06),(.32,.21),(0,-.28)]:
        m.oval(x+dx*r,y+dy*r,z-.02,.37*r,.38*r,.34*r,red,6,True)


def cap(m,h,r,c):
    # Crooked crown, rolled brim, trailing pompom.
    m.rod((0,h,0),(.06,h+.237,.02),r*.97,r*.62,c,14)
    m.rod((.059,h+.208,.02),(.25,h+.311,.04),r*.66,r*.24,c,10)
    m.rod((.236,h+.31,.04),(.343,h+.152,.027),r*.26,.018,c,8)
    m.oval(.34,h+.135,.024,.082,.093,.086,white,8)
    piping(m,h-.032,r,r*.95,white,.087)
    fur(m,h,r*.94,r*.89,.058,white,16)
    garland(m,-.125,h+.047,-r,.079)


def buckle(m,y,w,d,large=False):
    k=1.5 if large else 1
    piping(m,y-.071*k,w,d,coal,.145*k)
    for s in sides:
        m.box(s*.111*k,y,-d,.028*k,.146*k,.04,gold)
        m.box(0,y+s*.071*k,-d,.24*k,.024*k,.045,gold)
        m.box(s*.205*k,y,-d*.83,.031*k,.155*k,.04,brass,True)
    m.box(-.047*k,y,-d-.018,.125*k,.02,.025,gold,True)


def santa(boots,face):
    m=Model('gordo')
    m.lathe(0,0,[(.52,.49,.408),(.61,.605,.474),(.92,.641,.55),(1.18,.664,.564),
                  (1.48,.594,.487),(1.68,.571,.391),(1.847,.29,.251)],red,18)
    piping(m,.509,.612,.486,white,.124)
    fur(m,.55,.564,.447,.087,n=21)
    buckle(m,.98,.667,.569,True)
    for i in range(4):
        m.oval(0,1.15+i*.113,-.565+.018*i*i,.049,.049,.043,gold,8)
    # Drawstring sack on one shoulder, with a ribboned parcel poking out.
    m.oval(-.239,1.31,.42,.487,.573,.36,brown,12)
    m.rod((-.24,1.62,.42),(-.46,1.91,.364),.26,.115,brass,9)
    m.rod((-.45,1.87,.367),(-.56,1.999,.33),.089,.19,brown,9)
    m.box(-.5,1.982,.329,.226,.244,.21,fir)
    m.box(-.5,1.991,.329,.042,.25,.22,gold,True)
    face(m,skin,white,2,1.26)
    m.oval(0,1.967,-.255,.083,.071,.072,rose,8)
    m.oval(0,1.798,-.205,.31,.219,.196,white,12)
    for i in range(9):
        x=(i-4)*.069
        m.rod((x,1.86,-.327+x*x),(x*.82,1.431+3*x*x,-.526+1.64*x*x),
              .088,.017,white if i%2 else (.83,.89,.99),7)
    for s in sides:
        m.oval(s*.153,1.97,-.19,.068,.045,.036,rose,7,True)
        m.rod((0,1.919,-.342),(s*.193,1.88,-.309),.049,.056,white,8)
        m.rod((s*.171,1.886,-.313),(s*.277,1.948,-.269),.054,.009,ivory,7)
        m.oval(s*.227,2.008,.012,.083,.166,.147,white,7)
    cap(m,2.145,.311,red)
    boots(m,wine,ink,gold,.258,.77)
    for s in sides:
        x=s*.605
        m.joint(x,1.586,0)
        m.oval(x,1.494,0,.187,.218,.205,red,10)
        m.rod((x,1.54,0),(s*.71,1.18,0),.173,.138,red,10)
        m.hinge(s*.71,1.18,0)
        m.rod((s*.71,1.23,0),(s*.742,.978,0),.146,.166,red,9)
        m.lathe(s*.742,0,[(.914,.173,.168),(1.038,.175,.169)],white,10)
        m.oval(s*.742,.867,-.025,.14,.164,.152,coal,9)
        m.oval(s*.643,.878,-.124,.073,.087,.072,ink,7,True)
    m.finish()


def villagers(name,boots,arms,face):
    m=Model(name)
    elf=name=='volador'
    lady=name=='padre'
    c=fir if lady else jade if elf else red
    if lady:
        m.lathe(0,0,[(.149,.446,.348),(.32,.45,.36),(.92,.291,.22),(1.179,.221,.193),
                      (1.45,.31,.236),(1.607,.225,.162)],c,24,False,.066)
        for y,col in [(.156,wine),(.211,ivory),(.289,gold)]:
            piping(m,y,.458,.362,col)
        m.panel([(-.163,1.12,-.221),(.163,1.12,-.221),(.295,.487,-.353),
                 (.212,.407,-.369),(-.212,.407,-.369),(-.295,.487,-.353)],ivory)
        for j in range(-2,3):
            m.star(.098*j,.531,-.358,.041,red if j%2 else fir,5,True)
        buckle(m,1.096,.251,.222)
        face(m,skin,steel,smile=True)
        m.oval(0,1.937,.033,.243,.154,.226,white,10)
        m.oval(0,2.079,.132,.151,.142,.127,silver_blue,9)
        for s in sides:
            for i in range(3):
                m.oval(s*.191,1.776+.082*i,-.035,.068,.075,.119,white,7)
            for i in range(12):
                def ring(a):
                    return (s*.088+.072*cos(a),1.813+.062*sin(a),-.234)
                m.rod(ring(i*tau/12),ring((i+1)*tau/12),.009,.009,brass,4,True)
            m.rod((s*.046,1.561,-.173),(s*.229,1.592,-.128),.063,.077,red,7)
        m.box(0,1.83,-.23,.044,.012,.017,brass)
        garland(m,.146,1.996,-.151,.081)
        bell(m,0,1.549,-.23,.053)
    else:
        m.lathe(0,0,[(.744,.31,.211),(.961,.257,.18),(1.218,.238,.175),
                      (1.51,.326,.208),(1.604,.143,.128)],c,12)
        buckle(m,1.005,.273,.199)
        if elf:
            face(m,skin,brown,smile=True)
            for s in sides:
                m.rod((s*.167,1.795,0),(s*.385,1.972,.045),.081,.003,skin,7)
                m.rod((s*.155,1.947,-.103),(s*.201,1.804,-.104),.077,.017,brown,7)
                m.patch(-.213,[(0,1.55),(s*.249,1.599),(s*.161,1.361)],red)
                bell(m,s*.16,1.376,-.221,.036)
            cap(m,1.934,.228,fir)
            for i in range(9):
                a=i*tau/9
                m.rod((.27*sin(a),.815,.178*cos(a)),(.329*sin(a),.611,.234*cos(a)),.096,.004,red,5)
        else:
            # Enamel jacket, gold braid, a hinged wooden jaw and plumed shako.
            m.lathe(0,0,[(1.554,.181,.166),(1.62,.237,.2),(2.039,.237,.2)],ivory,12)
            for s in sides:
                m.box(.098*s,1.851,-.195,.064,.09,.021,white)
                m.oval(.098*s,1.848,-.211,.022,.036,.018,blue,6)
                m.rod((s*.031,1.89,-.22),(s*.188,1.962,-.16),.028,.014,ink)
                m.rod((0,1.726,-.235),(s*.153,1.692,-.221),.036,.05,ink)
                m.rod((s*.14,1.692,-.221),(s*.239,1.78,-.136),.044,.001,ink)
                m.oval(s*.232,1.795,0,.054,.175,.132,white,7)
                for j in range(4):
                    y=1.155+j*.101
                    m.rod((0,y-.04,-.216),(s*.187,y,-.164),.013,.013,gold,5,True)
                    m.oval(s*.185,y,-.169,.032,.032,.031,brass,5)
            m.rod((0,1.87,-.189),(0,1.749,-.268),.038,.047,red)
            m.box(0,1.619,-.213,.191,.114,.051,ink)
            for j in range(-2,3):
                m.box(.034*j,1.633,-.246,.029,.052,.011,white,True)
            m.lathe(0,0,[(1.984,.262,.222),(2.334,.309,.257),(2.386,.283,.24)],coal,14)
            for y in [1.984,2.034,2.334]:
                piping(m,y,.279 if y<2.1 else .314,.24 if y<2.1 else .266,gold)
            m.star(0,2.193,-.27,.12,gold)
            m.rod((0,2.302,-.089),(.101,2.612,.078),.074,.017,red)
    boots(m,red if elf else blue,coal,gold,studs=not elf)
    arms(m,c,white if not elf else wine,red if elf else gold)
    if lady:
        m.rod((.37,1,-.09),(.37,1,-.15),.162,.16,ginger,12)
        for i in range(7):
            m.oval(.37+.103*sin(i),1+.1*cos(i),-.149,.022,.021,.015,brown,5,True)
    elif not elf:
        m.box(.386,.94,-.128,.086,.552,.112,brown)
        m.rod((.386,.79,-.125),(.386,.322,-.125),.046,.04,coal,8)
        for i in range(3):
            m.lathe(.386,-.125,[(.351+i*.153,.055,.055),(.388+i*.153,.055,.055)],gold,8,True)
    else:
        m.joint(0,1.511,.123)
        m.panel([(-.19,1.5,.151),(.19,1.5,.151),(.077,.809,.342),(0,.941,.33),(-.084,.782,.365)],wine)
    m.finish()


silver_blue=(.59,.703,.779)


def gingerbread(boots,arms):
    m=Model('luchador')
    m.lathe(0,0,[(.753,.252,.126),(.912,.27,.137),(1.22,.227,.131),
                  (1.457,.345,.152),(1.551,.269,.131)],ginger,14)
    m.rod((0,1.806,.103),(0,1.806,-.107),.352,.352,brown,22)
    m.rod((0,1.806,-.104),(0,1.806,-.133),.351,.317,ginger,22)
    for i in range(32):
        def point(a):
            r=.286+.014*cos(a*16)
            return (r*sin(a),1.806+r*cos(a),-.14)
        m.rod(point(i*tau/32),point((i+1)*tau/32),.015,.015,white,5,True)
    for s in sides:
        m.oval(s*.111,1.856,-.152,.046,.057,.022,ink,8)
        m.oval(s*.095,1.877,-.174,.011,.014,.008,white,5,True)
        m.rod((s*.049,1.909,-.154),(s*.187,1.975,-.155),.019,.028,white)
        m.oval(s*.195,1.762,-.15,.034,.026,.021,rose,6)
        m.rod((0,1.468,-.153),(s*.144,1.476,-.207),.032,.089,red,7)
        for i in range(7):
            x=s*(.222-.039*sin(i*.61))
            m.oval(x,.906+i*.079,-.081,.023,.026,.026,ivory,5,True)
    for i in range(-4,4):
        def lip(j): return (.039*j,1.689+.0042*j*j,-.151)
        m.rod(lip(i),lip(i+1),.016,.016,white)
    m.oval(0,1.469,-.206,.053,.062,.05,wine)
    for i,c in enumerate([red,jade,gold]):
        m.oval(0,1.297-.147*i,-.132,.06,.06,.046,c,9)
        m.oval(-.017,1.317-.147*i,-.178,.012,.012,.006,white,5,True)
    boots(m,ginger,ginger,white)
    arms(m,ginger,ginger,white)
    m.joint(0,1.514,.108)
    m.rod((0,1.51,.107),(0,.962,.194),.069,.097,red,7)
    m.finish()


def snowman():
    m=Model('granjero')
    for y,r in [(.494,.484),(1.207,.392),(1.805,.304)]:
        m.lathe(0,0,[(y+r*sin(a*pi/12),r*cos(a*pi/12),r*cos(a*pi/12))
                      for a in range(-5,6)],(.848,.939,1),16)
    for s in sides:
        m.oval(.117*s,1.861,-.274,.044,.052,.048,ink,7)
        m.rod((.037*s,1.894,-.303),(.225*s,1.972,-.174),.017,.027,brown)
    for i in range(-3,4):
        m.oval(.054*i,1.675+i*i*.008,-.268+i*i*.003,.02,.025,.025,coal,5,True)
    m.rod((0,1.802,-.285),(.059,1.753,-.591),.063,.002,(1,.196,.007),9)
    for y,z in [(.991,.332),(1.159,.386),(1.313,.38)]:
        m.oval(0,y,-z,.041,.05,.031,coal,6)
    piping(m,1.99,.402,.389,ink,.039)
    m.lathe(0,0,[(2.027,.224,.221),(2.296,.257,.241),(2.314,.239,.215)],coal,14)
    piping(m,2.043,.238,.231,red,.078)
    garland(m,-.121,2.114,-.213,.105)
    piping(m,1.444,.331,.321,wine,.148)
    for j in range(6):
        m.box(.182,1.416-.082*j,-.353,.14,.086,.052,jade if j%2 else fir)
    for s in sides:
        m.joint(.15*s,.41,0)
        m.oval(.15*s,.092,-.061,.157,.083,.223,silver_blue,8)
    for s in sides:
        m.joint(s*.29,1.339,0)
        m.rod((s*.257,1.339,0),(s*.506,1.066,0),.069,.045,brown,7)
        for j in range(3):
            m.rod((s*.506,1.066,0),(s*(.471+j*.108),.778,-.039*j),.037,.014,brown)
    m.finish()


def antlers(m,s):
    path=[(.083,1.109,-.484),(.207,1.276,-.418),(.327,1.369,-.345),(.378,1.593,-.264)]
    for i in range(3):
        x,y,z=path[i]
        u,v,w=path[i+1]
        m.rod((s*x,y,z),(s*u,v,w),.043-i*.009,.03 if i<2 else .005,ivory,7)
        m.rod((s*u,v,w),(s*(u-.062),v+.119,w-.079),.025,.003,gold,6,True)


def quadruped(name,gleam):
    m=Model(name)
    deer=name=='chupacabra'
    hide=(.348,.115,.036) if deer else steel
    trim=ivory if deer else brass
    m.rod((0,.676,.381),(0,.742,-.308),.171,.229,hide,10)
    m.oval(0,.672,.247,.207,.221,.254,hide,9)
    m.oval(0,.689,-.266,.223,.244,.223,trim,10)
    m.rod((0,.708,-.312),(0,.729,.319),.182,.139,hide,9)
    for s in sides:
        for i in range(5):
            z=i*.125-.212
            m.oval(s*(.205-.008*i),.762+.037*(i%2),z,.018,.03,.04,white if deer else gold,6,True)
        if not deer:
            for i in range(4):
                m.rod((s*.13,.83,-.26+i*.13),(s*.176,1.048,.015+i*.13),.091,.006,blue,6)
    for s,t in [(-1,-1),(1,1),(1,-1),(-1,1)]:
        x=s*.142
        z=t*.296
        m.joint(x,.682,z)
        m.rod((x,.731,z),(x,.366,z+t*.082),.114,.059,hide)
        m.rod((x,.376,z+t*.082),(x,.08,z),.061,.043,trim)
        m.oval(x,.36,z+t*.082,.075,.072,.072,red if deer else brass,7)
        m.oval(x,.066,z-.036,.076,.069,.113,coal,7)
        if not deer:
            m.rod((x,.341,z+t*.082),(x,.125,z),.045,.044,steel,7)
            m.rod((x,.182,z+t*.026),(x,.121,z),.071,.063,gold)
    m.joint(0,.841,-.361)
    m.rod((0,.728,-.289),(0,1.002,-.539),.187,.124,hide,10)
    m.oval(0,.983,-.553,.171,.187,.196,hide,11)
    m.rod((0,.944,-.597),(0,.882,-.856),.129,.081,trim,9)
    m.oval(0,.883,-.862,.081,.072,.066,(*red,15) if deer else ink,8)
    m.rod((0,.781,-.33),(0,.856,-.397),.202,.192,red,10)
    bell(m,0,.698,-.526,.081)
    for s in sides:
        m.rod((s*.109,1.045,-.53),(s*.291,1.219,-.55),.082,.004,hide)
        m.oval(s*.187,1.135,-.576,.042,.057,.017,rose if deer else blue,6,True)
        gleam(m,s*.102,1.013,-.699,.034,ivory if deer else red)
        if deer:
            antlers(m,s)
        else:
            m.rod((s*.029,1.028,-.747),(s*.201,1.169,-.572),.036,.009,gold)
            m.rod((s*.071,.868,-.681),(s*.077,.857,-.852),.056,.032,ink)
            for i in range(4):
                m.rod((s*.069,.883,-.689-i*.044),(s*.069,.785,-.699-i*.044),.021,.003,ivory,5,True)
    m.joint(0,.754,.349)
    m.rod((0,.706,.319),(0,.884,.537),.09,.087,hide)
    m.rod((0,.856,.511),(0,.969,.63 if deer else .976),.101,.008,trim)
    m.finish()


def krampus(boots,gleam):
    m=Model('cucuy')
    fur_color=(.082,.024,.033)
    m.lathe(0,0,[(.772,.47,.307),(1.436,.398,.323),(1.976,.679,.428),
                 (2.268,.48,.31),(2.366,.251,.177)],fur_color,16,False,.071)
    m.oval(0,2.319,-.204,.34,.342,.305,wine,11)
    m.oval(0,2.212,-.46,.216,.152,.138,ink,10)
    m.oval(0,2.28,-.571,.139,.076,.063,coal)
    for i in range(-3,4):
        x=.042*i
        m.rod((x,2.208,-.602+x*x),(x,2.126+.006*i*i,-.608+x*x),.023,.002,ivory,6)
    m.rod((0,2.121,-.575),(.084,1.865,-.647),.053,.026,red,8)
    for s in sides:
        gleam(m,s*.129,2.389,-.474,.054,(1,.143,.013))
        m.rod((s*.044,2.426,-.531),(s*.321,2.568,-.316),.044,.094,ink)
        path=[(.189,2.501),(.357,2.674),(.565,2.794),(.617,2.965),(.519,3.131)]
        for i in range(4):
            x,y=path[i]
            u,v=path[i+1]
            m.rod((s*x,y,-.174),(s*u,v,-.178),.123-.026*i,.097-.026*i,brass if i<2 else ivory,8)
            m.rod((s*x,y,-.174),(s*(x*.79+u*.21),y*.79+v*.21,-.174),.134-.026*i,.137-.026*i,brown,8,True)
        for i in range(6):
            x=.28+.051*i
            m.rod((s*x,2.197-.043*i,-.179),(s*(x+.105),1.77-.034*i,-.32),.122,.007,coal if i%2 else ink,6)
        for i in range(6):
            m.oval(s*.083*i,1.469+.014*i*i,-.375,.051,.068,.051,brass if i%2 else gold,6,True)
    bell(m,0,1.356,-.402,.147)
    buckle(m,1.066,.461,.333)
    boots(m,coal,ink,wine,.189,1.019)
    for s in sides:
        m.joint(s*.605,1.996,0)
        m.rod((s*.582,2.039,0),(s*.715,1.547,0),.203,.144,fur_color,9)
        m.hinge(s*.715,1.55,0)
        m.rod((s*.715,1.594,0),(s*.763,1.103,0),.165,.124,ink,9)
        m.lathe(s*.752,0,[(1.162,.161,.167),(1.283,.168,.169)],brass,10)
        m.oval(s*.762,1.027,-.029,.155,.147,.153,coal)
        for i in range(4):
            x=s*(.667+i*.063)
            m.rod((x,.972,-.087),(x,.796,-.174),.034,.004,ivory)
    m.finish()



def spirit(angel,face,gleam):
    m=Model('lechuza' if angel else 'llorona')
    h=.827 if angel else 1.85
    c=ivory if angel else (.158,.458,.68)
    m.lathe(0,0,[(.046,.351,.318),(h*.46,.232,.22),(h-.214,.254,.186),
                 (h-.146,.123,.12)],c,20,False,.16)
    piping(m,.053,.354,.325,gold if angel else ice)
    if angel:
        face(m,skin,brown,h,.921,smile=True)
        m.oval(0,h+.121,.052,.205,.123,.164,gold,10)
        m.star(0,h-.368,-.234,.135,gold)
        for i in range(14):
            def ring(a): return (.249*cos(a),h+.306,.202*sin(a))
            m.rod(ring(i*tau/14),ring((i+1)*tau/14),.017,.017,(*gold,15),6)
    else:
        m.oval(0,h,-.02,.223,.265,.214,coal,9)
        m.rod((0,h,.026),(0,h+.332,.071),.267,.137,blue,9)
        for s in sides:
            gleam(m,s*.089,h+.022,-.241,.038,ice)
            for i in range(6):
                x=s*(.186+i*.029)
                m.rod((s*.177,h+.153,-.091),(x,h-.491-.157*(i%3),-.18),.057,.007,ice,6)
                m.rod((s*.21,.682,.06*i),(x*1.45,-.12-.071*(i%3),.072*i),.083,.002,c)
        for i in range(5):
            m.star(0,.33+i*.202,-.292+.016*i,.039,white,5,True)
    m.joint(-.11,h*.4,0)
    m.joint(.11,h*.4,0)
    for s in sides:
        m.joint(s*.203,h-.232,0)
        if angel:
            m.rod((s*.169,.617,0),(s*.987,1.046,.049),.116,.043,gold,8)
            for i in range(9):
                x=.214+i*.087
                m.rod((s*x,.581+i*.045,0),(s*(x+.307+i*.037),.094+.125*i,.076),
                      .096,.009,white if i%2 else ivory,7)
                m.rod((s*x,.672+i*.043,-.031),(s*(x+.269),.46+.064*i,-.058),.072,.005,ivory,6,True)
        else:
            m.rod((s*.203,1.654,0),(s*.356,1.071,0),.108,.184,c,9)
            m.oval(s*.356,1.002,0,.079,.121,.09,ice,7)
            for j in range(4):
                x=s*(.285+j*.043)
                m.rod((x,.971,0),(x,.847,-.045),.022,.004,white,5,True)
            if s==1:
                m.rod((.356,.933,0),(.356,.701,0),.015,.015,brass)
                m.oval(.356,.649,0,.134,.134,.06,ivory,12)
                m.rod((.356,.649,-.067),(.356,.761,-.067),.011,.011,ink)
                m.rod((.356,.649,-.067),(.419,.689,-.067),.011,.011,ink)
    m.finish()


def grinch():
    # Julia Lemke, Mr.Grinch. See public/credits/El-Halo-Grinch.txt.
    # Pass -- --winter /path/to/mrgrinch (containing source/ and textures/).
    import bpy
    import sys
    import numpy as np
    from pathlib import Path
    folder = Path(sys.argv[sys.argv.index('--winter')+1])
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(folder/'source'/'GrinchFinal.fbx'), use_anim=False)
    imported = set(bpy.data.objects) - before
    # Replace the separate high-poly eyeballs with readable painted eyes.
    meshes = sorted((o for o in imported if o.type == 'MESH'
                     and len(o.data.materials)==1 and o.data.materials[0].name=='body'),
                    key=lambda o:o.name)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    obj = bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.delete_loose()
    bpy.ops.mesh.remove_doubles(threshold=.000001)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = obj.modifiers.new('Winter LOD','DECIMATE')
    mod.ratio = .009
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.delete_loose()
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh = obj.data
    image = bpy.data.images.load(str(folder/'textures'/'GrinchFinal_BaseColor.body.png'))
    w,h = image.size
    pixels = np.empty(w*h*4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(h,w,4)
    uv = mesh.uv_layers.active.data
    colors = {}
    for face in mesh.polygons:
        for i in face.loop_indices:
            u,v = uv[i].uv
            rgb = pixels[int(v*h)%h,int(u*w)%w,:3]
            colors[mesh.loops[i].vertex_index] = tuple(rgb)

    # FBX is Z-up, looking along +X. Fold the T-pose down around
    # each shoulder before binding the four existing walk-cycle joints.
    m = Model('nahual')
    for arm in (False,True):
        for side in sides:
            m.joint(side*(.184 if arm else .089),1.014 if arm else .442,0)
            m.hinge(side*(.272 if arm else .089),.754 if arm else .233,0)
    for vertex in mesh.vertices:
        a,b,c = vertex.co
        x,y,z = (b-.002)*4.4, (c+.0033)*3.6, -(a+.025)*4.4
        side = 1 if x>0 else -1
        bone, distal = 0, False
        if y>1.10:
            scale = 1 + .44*min(1,(y-1.10)/.09)
            x *= scale
            z = (z+.04)*scale-.04
            y = 1.10+(y-1.10)*1.12
        if abs(x)>.17 and .91<y<1.105:
            reach = abs(x)-.184
            x = side*(.184 + reach*.34 + (y-1.014)*.94)
            y = 1.014 - reach*.80 + (y-1.014)*.34
            z -= max(0,reach-.31)*.39
            bone,distal = (3 if side<0 else 4), reach>.31
        elif y<.44:
            bone,distal = (1 if side<0 else 2), y<.233
        m.points.append((x,y,z))
        m.colors.append((*colors[vertex.index], (bone*16+8*distal)/255))
    m.faces.extend(list(f.vertices) for f in mesh.polygons)
    for item in set(bpy.data.objects)-before:
        bpy.data.objects.remove(item,do_unlink=True)
    m.bone,m.distal = 0,False
    # Keep the expression legible under the brim at street distance.
    for s in sides:
        m.oval(s*.059,1.306,-.163,.055,.033,.024,(1,.81,.13),10)
        m.oval(s*.045,1.305,-.186,.016,.022,.009,wine,8)
        m.oval(s*.041,1.312,-.194,.005,.006,.004,white,6,True)
        m.rod((s*.006,1.315,-.189),(s*.11,1.354,-.166),.014,.022,ink,8)
        m.rod((s*.11,1.354,-.166),(s*.155,1.37,-.128),.022,.003,ink,8)
    m.rod((-.05,1.211,-.186),(-.108,1.225,-.158),.007,.006,ink)
    m.rod((-.108,1.225,-.158),(-.135,1.253,-.138),.006,.002,ink)
    m.oval(0,1.27,-.207,.034,.019,.016,(.08,.14,.008),8)
    piping(m,1.085,.161,.164,red,.058)
    m.rod((-.104,1.11,-.13),(-.139,.868,-.19),.055,.047,wine)
    cap(m,1.438,.187,red)
    m.finish()


def build(boots,arms,face,gleam):
    grinch()
    santa(boots,face)
    for name in ('padre','mariachi','volador'):
        villagers(name,boots,arms,face)
    gingerbread(boots,arms)
    snowman()
    krampus(boots,gleam)
    quadruped('chupacabra',gleam)
    quadruped('wolf',gleam)
    spirit(True,face,gleam)
    spirit(False,face,gleam)
