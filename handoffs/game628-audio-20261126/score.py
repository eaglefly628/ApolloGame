"""Original score, Foley recipes and dialogue direction for Wutong Street."""


def hz(midi):
    return round(440 * 2 ** ((midi - 69) / 12), 3)


# Four bars of the main theme. Each tuple is beat, semitones from tonic, sustain.
THEME = [
    (0.5, 4, .68), (1.5, 7, .42), (2, 9, .75), (3, 7, .78),
    (4.5, 2, .65), (5.5, 4, .42), (6, 7, 1.64),
    (8, 9, .75), (9, 12, .42), (9.5, 14, .42), (10, 12, 1.55),
    (12.5, 7, .63), (13.5, 4, .41), (14, 2, 1.6),
]
ANSWER = [
    (.25, 12, .7), (1.25, 11, .46), (2, 7, 1.5),
    (4, 4, .77), (5, 7, .42), (5.5, 9, .4), (6, 11, 1.48),
    (8.5, 12, .86), (9.75, 16, .62), (10.5, 14, 1.2),
    (12, 9, .66), (13, 7, .65), (14, 4, 1.75),
]
BRIDGE = [
    (0, 9, 1.25), (1.5, 12, .64), (2.5, 16, 1.22),
    (4.5, 14, .72), (5.5, 11, .4), (6, 7, 1.62),
    (8.25, 9, .71), (9.25, 7, .48), (10, 4, 1.5),
    (12, 2, .72), (13, 4, .42), (13.5, 2, .42), (14.5, -1, 1.28),
]
HUM = [
    (0, 4, 1.3), (2, 7, 1.55), (4.5, 2, 1.15), (6, 7, 1.7),
    (8.5, 9, 1.28), (10, 12, 1.6), (12.5, 7, .82), (14, 4, 1.6),
]
BAKERY = [
    (.25, 7, .41), (1, 12, .62), (2, 9, .42), (2.75, 7, .51),
    (4, 4, .57), (4.75, 7, .47), (5.5, 11, .63), (6.5, 14, .85),
    (8, 16, .61), (9, 12, .49), (9.75, 9, .63), (11, 7, .53),
    (12.5, 4, .59), (13.25, 2, .52), (14.5, 7, 1.25),
]
CHORDS = {
    'I': (0, (4, 7, 11, 14)), 'vi': (-3, (0, 4, 7, 11)),
    'IV': (-7, (0, 4, 7, 9)), 'V': (-5, (2, 5, 9, 11)),
    'ii': (-10, (2, 5, 9, 12)), 'iii': (-8, (4, 7, 11, 14)),
    'iv': (-7, (0, 3, 7, 8)), 'Vsus': (-5, (0, 2, 7, 9)),
}
FORM = ('I vi IV V', 'I iii IV V', 'vi iii ii V', 'I vi IV Vsus')

# Cue ID, display name, trigger, tempo, MIDI tonic, arrangement, phrases.
MUSIC = [
    ('title', '《梧桐街来信》', '标题与开始菜单', 88, 60, 'title', [THEME, ANSWER, BRIDGE, THEME]),
    ('wardrobe', '《镜子旁边》', '捏脸与试衣', 103, 62, 'light', [BAKERY, THEME, ANSWER, BAKERY]),
    ('street-morning', '《第一炉》', '前街清晨', 98, 62, 'light', [THEME, BAKERY, BRIDGE, ANSWER]),
    ('street-day', '《树影往东》', '前街白天', 112, 60, 'street', [THEME, ANSWER, BAKERY, THEME]),
    ('street-evening', '《橱窗亮了》', '前街傍晚及夜间', 75, 55, 'night', [HUM, ANSWER, BRIDGE, HUM]),
    ('back-street', '《晾衣绳上的风》', '后街与走廊', 81, 57, 'home', [THEME, HUM, BRIDGE, ANSWER]),
    ('home', '《把灯打开》', '玩家小屋', 70, 60, 'home', [HUM, THEME, HUM, BRIDGE]),
    ('shop-bakery', '《黄油和纸袋》', '面包房、食品铺', 106, 65, 'light', [BAKERY, THEME, BAKERY, ANSWER]),
    ('cat-cafe', '《窗台空了一半》', '猫咖', 86, 60, 'night', [BAKERY, HUM, BRIDGE, THEME]),
    ('rain', '《屋檐下面》', '下雨时的室外主题', 72, 55, 'night', [HUM, THEME, BRIDGE, HUM]),
    ('snow', '《街上轻了一点》', '下雪时的室外主题', 66, 62, 'snow', [HUM, ANSWER, BRIDGE, THEME]),
    ('fishing', '《等水面回答》', '池塘垂钓', 68, 57, 'home', [HUM, THEME, HUM, BRIDGE]),
    ('bus', '《下一站，梧桐街》', '公交车内短途', 93, 60, 'street', [BAKERY, THEME, BRIDGE, BAKERY]),
    ('neighbor', '《棋盘先摆上》', '居民室内、下棋', 94, 55, 'title', [BAKERY, ANSWER, BRIDGE, THEME]),
]


def compose(bpm, tonic, style, phrases):
    notes = []

    def note(beat, key, dur, gain, wave='sine'):
        notes.append(dict(beat=round(beat, 3), freq=hz(key), dur=round(dur, 3),
                          gain=round(gain, 4), wave=wave))

    for phrase_index, melody in enumerate(phrases):
        progression = FORM[phrase_index].split()
        if style in ('night', 'snow') and phrase_index == 2:
            progression = 'vi iii iv Vsus'.split()
        for local_bar, symbol in enumerate(progression):
            bar = phrase_index * 16 + local_bar * 4
            root, tones = CHORDS[symbol]
            steps = {
                'title': ((0, 0), (.65, 1), (1.45, 2), (2.55, 1), (3.23, 3)),
                'light': ((.52, 1), (1.28, 2), (2.02, 0), (2.54, 2), (3.28, 3)),
                'street': ((.58, 1), (1.31, 2), (2.59, 3), (3.31, 1)),
                'home': ((.18, 0), (1.12, 1), (2.27, 2), (3.24, 1)),
                'night': ((.22, 0), (1.48, 2), (2.68, 1)),
                'snow': ((.22, 2), (1.52, 1), (3.04, 3)),
            }[style]
            note(bar, tonic + root - 12, 1.62 if style in ('street', 'light') else 2.8, .104)
            if style in ('street', 'light', 'title'):
                note(bar + 2.06, tonic + root - (5 if root > -8 else 0), .94, .057, 'triangle')
            for beat, degree in steps:
                pitch = tonic + tones[degree]
                note(bar + beat, pitch, min(1.25, 3.87 - beat), .038 if style == 'snow' else .054, 'triangle')
                if style in ('snow', 'title', 'night'):
                    note(bar + beat + .04, pitch + 12, .5, .013)
            if style not in ('street', 'light'):
                for tone in tones[:2]:
                    note(bar + .31, tonic + tone - 12, 3.25, .028)

        for i, (beat, pitch, dur) in enumerate(melody):
            if style == 'snow' and i % 5 == 3:
                continue
            start = phrase_index * 16 + beat
            dur = min(dur, 63.94 - start)
            octave = 0 if style in ('night', 'home') else 12
            lead = tonic + pitch + octave
            gain = (.098 if style in ('night', 'home', 'snow') else .125) * (1 - .08 * (i % 3))
            note(start, lead, dur, gain, 'sine' if style in ('night', 'snow') else 'triangle')
            note(start + .01, lead + 12, min(.28, dur - .01), gain * .20)
            if style in ('title', 'home', 'night', 'snow') and start + dur + .24 < 64:
                note(start + .24, lead, dur, gain * .13)
    return dict(bpm=bpm, loopBeats=64, gain=.86, notes=sorted(notes, key=lambda n: n['beat']))


def tone(freq, end=None, dur=.15, gain=.20, wave='sine', at=0, attack=.005):
    part = dict(freq=freq, dur=dur, gain=gain, wave=wave, at=at, attack=attack)
    if end is not None:
        part['freqTo'] = end
    return part


def noise(dur, gain, at=0, attack=.004):
    return dict(noise=True, dur=dur, gain=gain, at=at, attack=attack)


def knock(freq, at=0, weight=1):
    return [tone(freq, freq * .53, .15, .28 * weight, 'triangle', at),
            tone(freq * 2.31, freq * 1.9, .05, .14 * weight, 'sine', at),
            noise(.042, .078 * weight, at)]


def bell(base, at=0, weight=1):
    return [tone(base, dur=.44, gain=.18 * weight, at=at),
            tone(base * 2.01, dur=.25, gain=.060 * weight, at=at),
            tone(base * 2.76, dur=.11, gain=.037 * weight, at=at)]


def sparkle(keys, interval=.11, weight=1):
    return [partial for i, key in enumerate(keys) for partial in bell(hz(key), i * interval, weight)]


def swish(duration=.24, strength=.14):
    return [noise(duration, strength, attack=.027),
            noise(duration * .55, strength * .48, duration * .23, .014)]


def splash(strength=1):
    return [noise(.21, .18 * strength, attack=.015),
            *[tone(f, f * 1.27, .11, .096 * strength, at=t)
              for t, f in [(0, 221), (.046, 337), (.11, 463), (.173, 386)]]]


EFFECTS = {}


def cue(key, label, parts, gain=.74):
    EFFECTS[key] = (label, dict(gain=gain, partials=parts))


cue('ui.focus', '焦点移动', knock(575, weight=.36))
cue('ui.confirm', '确认按钮', [*knock(385, weight=.46), *bell(740, .034, .55)])
cue('ui.cancel', '返回／取消', [tone(440, 266, .13, .17, 'triangle'), noise(.04, .055)])
cue('ui.disabled', '当前不可操作', knock(162, weight=.61))
cue('ui.pause', '打开菜单', sparkle([64, 67], .08, .75))
cue('ui.resume', '继续游戏', sparkle([67, 64], .08, .65))
cue('ui.slider', '滑条步进', [tone(622, 528, .045, .096, 'triangle')])
cue('ui.page', '翻页／读招牌', [*swish(.18, .095), *knock(255, .09, .32)])
cue('ui.notification', '收件／消息', sparkle([69, 74], .13, .85))
cue('avatar.step', '外观选项切换', [*knock(473, weight=.45), tone(766, 912, .11, .068)])
cue('avatar.apply', '外观确认', sparkle([62, 66, 69, 76], .095, .92))
cue('scene.arrive', '进入梧桐街', sparkle([60, 64, 67, 69, 67], .22, .93))
cue('scene.indoor', '进入室内', [*knock(189, weight=.52), *bell(476, .10, .44)])
cue('door.open', '木门打开', [*knock(208, weight=.42), tone(124, 288, .34, .086, 'triangle', .05, .04)])
cue('door.close', '木门合上', [*knock(147), *knock(273, .069, .47)])
cue('door.knock', '敲门', [*knock(183, weight=.85), *knock(196, .18, .76), *knock(185, .34, .58)])
cue('door.locked', '门锁挡住', [*knock(270, weight=.48), *knock(151, .068, .63)])
cue('dialogue.open', '开始交谈', [tone(394, 478, .10, .121, 'triangle')])
cue('dialogue.choice', '确认对话选项', [tone(511, 652, .105, .116, 'triangle')])
cue('dialogue.close', '结束交谈', [tone(453, 340, .13, .112)])

for surface, label, pitch, roughness in [
    ('stone', '石板', 156, .122), ('wood', '木地板', 130, .061),
    ('dirt', '泥土', 94, .135), ('grass', '草地', 75, .138),
    ('snow', '雪', 118, .143), ('puddle', '积水', 186, .165),
]:
    for i, variant in enumerate((.87, 1.02, 1.13)):
        parts = [tone(round(pitch * variant), pitch * .54, .125, .142, 'triangle'),
                 noise(.078 + i * .009, roughness), noise(.052, roughness * .46, .034 + i * .007)]
        if surface == 'puddle':
            parts += [tone(370 * variant, 480, .13, .052, at=.03)]
        cue(f'footstep.{surface}.{i + 1}', f'{label}脚步 {i + 1}', parts, .56)

cue('movement.run-start', '起跑衣摆', [*swish(.19, .10), *knock(126, .027, .48)])
cue('movement.run-stop', '跑停摩擦', [*swish(.23, .149), *knock(105, .07, .49)])
cue('movement.cloth', '布料擦动', swish(.20, .085))
cue('shop.door-bell', '面包房门铃', [*bell(820), *bell(667, .09, .65), *bell(820, .22, .49)])
cue('shop.tray', '取下托盘', [*knock(361, weight=.63), *bell(1030, .03, .44)])
cue('shop.paper-bag', '牛皮纸袋', [*swish(.18, .16), noise(.12, .11, .08), noise(.067, .07, .21)])
cue('shop.bread', '酥皮／掰面包', [noise(.056, .155), noise(.035, .13, .046), noise(.088, .14, .10)])
cue('shop.oven', '烤炉计时铃', [*bell(681), *bell(688, .114, .78), *bell(688, .234, .61)])
cue('shop.coin', '一枚零钱', [*bell(1190, weight=.70), *bell(1520, .054, .34)])
cue('shop.checkout', '成交／扣款与入袋', [*knock(331, weight=.58), *sparkle([72, 76, 79], .084, .86)])
cue('shop.no-funds', '零钱不足', [tone(309, 258, .15, .18, 'triangle'), tone(238, 208, .16, .13, 'triangle', .11)])
cue('shop.sold-out', '售罄', [*knock(294, weight=.51), *knock(203, .11, .43)])
cue('shop.closed', '打烊招牌', [*knock(219, weight=.46), *bell(398, .067, .57)])
cue('inventory.pickup', '拾取／放入包中', sparkle([66, 71], .09, .75))
cue('inventory.put-away', '收起物件', [*swish(.145, .114), *knock(185, .08, .64)])
cue('inventory.full', '背包已满', [*knock(176, weight=.64), tone(247, 218, .15, .084, at=.061)])
cue('home.lamp-on', '开灯', [*knock(512, weight=.47), *bell(735, .028, .47)])
cue('home.lamp-off', '关灯', [*knock(409, weight=.43), tone(244, 169, .105, .064)])
cue('home.place-light', '放下小物件', knock(205, weight=.63))
cue('home.place-heavy', '家具落地', [*knock(110), *knock(165, .06, .55)])
cue('home.invalid', '此处放不下', knock(143, weight=.58))
cue('home.water', '给花浇水／添水', [*splash(.48), *[tone(310+i*29, 390+i*32, .10, .065, at=.20+i*.072) for i in range(8)], noise(.65, .071, .12, .10)])
cue('home.sit', '坐下', [*swish(.23, .08), tone(181, 118, .28, .08, 'triangle', .07, .035)])
cue('home.sleep', '就寝', sparkle([64, 62, 60], .23, .60))
cue('home.wake', '醒来', sparkle([60, 64, 69], .22, .67))
cue('resident.chess-piece', '棋子落桌', knock(345, weight=.74))
cue('resident.chess-capture', '吃子', [*knock(275, weight=.77), *knock(342, .074, .56)])
cue('resident.chess-check', '将军', [tone(393, 453, .15, .125, 'triangle'), tone(549, 520, .21, .096, at=.094)])
cue('resident.chess-result', '棋局结束', sparkle([62, 67, 66, 62], .16, .71))
cue('resident.memory', '记住一件共同经历', sparkle([67, 69, 72, 76], .15, .73))
cue('resident.appointment', '约好下次见面', sparkle([62, 66, 71], .135, .77))
cue('weather.drop', '屋檐水滴', [tone(515, 766, .078, .10), tone(362, 447, .10, .059, at=.044)])
cue('weather.umbrella', '撑开雨伞', [*swish(.31, .16), *knock(201, .19, .83)])
cue('weather.gust', '一阵风／落叶', [noise(.89, .074, attack=.24), noise(.51, .038, .23, .12)])
cue('street.bird', '梧桐树鸟叫', [tone(1550, 2280, .10, .10), tone(2100, 1340, .14, .085, at=.127), tone(1470, 2080, .094, .067, at=.317)])
cue('street.performer', '街头表演收势', [*swish(.18, .13), *knock(174, .10, .60)])
cue('street.applause', '零星掌声', [noise(.046, gain, at) for at, gain in [(0, .13), (.084, .15), (.17, .12), (.218, .10), (.309, .10), (.432, .074)]])
cue('bike.mount', '上车／车架轻响', [*knock(230, weight=.66), *bell(790, .063, .32)])
cue('bike.dismount', '下车／脚撑落地', [*knock(293, weight=.81), *knock(160, .071, .62)])
cue('bike.pedal', '踩踏／链条轻响', [noise(.04, .072, at) for at in [0, .036, .071, .105]])
cue('bike.freewheel', '滑行飞轮', [noise(.029, .093 * (1 - i/24), i*.041 + i*i*.0006) for i in range(12)])
cue('bike.brake', '刹车', [*swish(.24, .115), tone(1000, 309, .21, .064, 'triangle', .012, .022)])
cue('bike.bell', '自行车铃', [*bell(942), *bell(967, .087, .65)])
cue('bus.arrive', '公交靠站／气闸', [tone(84, 45, .78, .23, 'triangle', attack=.089), noise(.51, .155, .26, .083)])
cue('bus.door-open', '公交开门', [*swish(.40, .17), *knock(191, .28, .60)])
cue('bus.door-close', '公交关门', [*swish(.25, .13), *knock(151, .245, .80)])
cue('bus.pay', '刷卡／扣车费', [tone(778, dur=.10, gain=.13), tone(1046, dur=.15, gain=.125, at=.105)])
cue('bus.stop-request', '按下车铃', [*knock(373, weight=.47), *bell(730, .08, .64)])
cue('bus.depart', '公交起步', [tone(54, 104, .68, .16, 'triangle', attack=.065), noise(.48, .063, .10, .11)])
cue('bus.stop-jingle', '报站前奏', sparkle([60, 64, 69, 67], .16, .81))
cue('fishing.cast', '挥竿／抛线', [*swish(.31, .157), tone(777, 326, .25, .077, 'triangle', .088)])
cue('fishing.land', '浮漂入水', splash(.86))
cue('fishing.bite', '咬钩／浮漂下沉', [*splash(.65), tone(226, 390, .10, .11, at=.09)])
cue('fishing.hook', '提竿中钩', [*swish(.18, .132), *bell(678, .093, .54)])
cue('fishing.reel-loose', '松线收轮', [*knock(222, weight=.42), *knock(232, .075, .44), *knock(217, .147, .38)])
cue('fishing.reel-tight', '张力偏高', [tone(285, 414, .27, .127, 'triangle'), *knock(241, .17, .57)])
cue('fishing.catch', '鱼获到手', [*splash(.69), *[p | {'at': p['at'] + .32} for p in sparkle([62, 66, 69, 74], .11, .89)]])
cue('fishing.escape', '鱼脱钩／断线', [tone(502, 183, .23, .13, 'triangle'), noise(.18, .112, .15)])
cue('animal.cat-meow', '猫咪招呼', [tone(648, 415, .32, .16, 'triangle', attack=.07), tone(1296, 830, .24, .045, at=.028)])
cue('animal.cat-purr', '猫咪呼噜', [tone(38 + i % 3 * 2, 41, .13, .09, 'triangle', .06*i, .019) for i in range(12)])
cue('animal.cat-brush', '猫蹭到衣角', swish(.25, .095))
cue('animal.cat-refuse', '猫缩开／短鼻音', [tone(426, 307, .13, .124, 'triangle'), noise(.081, .075, .043)])
cue('animal.dog-bark', '狗吠', [*knock(141, weight=.62), tone(247, 127, .19, .175, 'triangle'), noise(.145, .097)])
cue('animal.dog-whine', '小狗哼唧', [tone(458, 640, .23, .147, 'triangle', attack=.054), tone(593, 348, .16, .106, at=.17)])
cue('animal.dog-collar', '狗项圈轻响', [*bell(1290, weight=.46), *bell(1530, .08, .40)])
cue('animal.ball', '球落地', [*knock(106, weight=.58), *knock(127, .17, .42), *knock(159, .29, .30)])
cue('animal.trust', '动物主动亲近', sparkle([64, 67, 69], .16, .69))
cue('activity.skill', '熟练度增长', sparkle([62, 66, 69, 71], .13, .77))
cue('activity.complete', '完成一件街坊小事', sparkle([60, 64, 67, 69, 74], .13, .84))
cue('activity.drink', '小酌／杯落桌', [*bell(810, weight=.49), *knock(252, .13, .57)])


# Role name, fundamental, syllable length, gap, brightness, onset and stress.
VOICES = {
    'baker': ('面包房店主', 148, .158, .031, .64, .020, .77),
    'fruit': ('隔壁店主／水果铺', 232, .106, .028, 1.05, .011, 1.10),
    'neighbor': ('后街棋友（候选）', 117, .180, .042, .53, .026, .70),
    'cafe': ('猫咖照料者（候选）', 205, .141, .035, .70, .030, .86),
    'grocer': ('杂货铺店主（候选）', 174, .118, .029, .92, .013, .60),
    'bus': ('公交报站（候选）', 189, .131, .023, .78, .019, .50),
}
# Fictional mora, with punctuation entered as tokens. Subtitle text is authored
# independently. Digits 1–5 are the relative intonation of each mora.
VOWELS = {
    'a': (740, 1300), 'e': (515, 1690), 'i': (350, 2260),
    'o': (470, 870), 'u': (340, 705),
}
LINE_READINGS = {
    'baker': {
        'hello': ('早上好，今天的第一炉面包刚出炉。站在门口也能闻见吧？',
                  'zo3 sa4 ma2 , gi3 te1 de2 ti4 i2 lu3 me4 bo3 ga2 chu2 lu1 . za4 na3 me2 ko2 ye3 ne2 mu1 je2 ba4 ?'),
        'pick': ('想聊些什么？', 'sha3 lo1 si3 se2 mo4 ?'),
        'street': ('梧桐树下已经有人摆好了椅子。晚一点再来，街上会更热闹。',
                   'wu2 to3 su4 ya2 i2 ji3 yo2 ne2 ba3 ho4 le2 i1 zi1 . wa2 yi3 de3 za4 la2 , je3 sha3 we4 ge2 re2 no1 .'),
        'bye': ('慢慢逛，等会儿见。', 'ma3 ma2 gua3 , de3 hue3 je1 .'),
    },
    'fruit': {
        'hello': ('我来借一点面粉，看来你也被香气吸引来了。',
                  'wo3 la4 je5 yi2 de4 me4 fe3 , ka4 la2 ni3 ye2 be4 sha5 chi4 si4 yi3 la2 le1 .'),
        'pick': ('想聊些什么？', 'sha4 lo5 si3 se2 mo4 ?'),
        'street': ('梧桐树下已经有人摆好了椅子。晚一点再来，街上会更热闹。',
                   'wu3 to5 su4 ya2 i3 ji5 yo3 ne2 ba4 ho5 le2 i3 zi2 . wa2 yi3 de5 za4 la3 , je3 sha5 we4 ge3 re4 no2 .'),
        'bye': ('慢慢逛，等会儿见。', 'ma3 ma4 gua5 , de3 hue4 je2 .'),
    },
    'neighbor': {
        'visit': ('进来坐。棋盘给你留着呢。', 'ji3 la2 zo1 . chi2 pa3 ge2 ni2 lu3 ze2 ne1 .'),
        'memory': ('昨天那步车我想明白了。周末再来。', 'zu2 te3 na2 bu2 che1 wo2 sha3 mi4 ba2 le1 . zo3 mo2 za2 la1 .'),
    },
    'cafe': {
        'greet': ('先把手放低一点。它会自己过来。', 'se3 ba4 so3 fa3 di2 yi3 de2 . ta2 we3 zi3 ji2 guo2 la1 .'),
        'return': ('它记得你。今天又坐在这个窗边呢。', 'ta3 ji4 de3 ni1 . ji3 te4 yo3 zo3 za2 ze3 ge2 chu3 be2 ne1 .'),
    },
    'grocer': {
        'greet': ('这个花盆结实。放窗边正好。', 'ze3 ge2 hua4 pe3 je4 shi2 . fa4 chu3 be2 ze3 ho1 .'),
        'closed': ('明早再来，我给你留一只。', 'mi3 zo2 za4 la3 , wo3 ge3 ni2 lu4 yi3 zhi1 .'),
    },
    'bus': {
        'wutong': ('下一站，梧桐街。', 'sha3 yi3 za4 , wu3 to3 je1 .'),
        'river': ('下一站，河边公园。', 'sha3 yi3 za4 , he3 be2 go3 ye1 .'),
    },
}
DIALOGUE_RECEIVERS = {'shopkeeper-1-dialogue': 'baker', 'shopkeeper-0-dialogue': 'fruit'}


def voice_line(role, reading):
    _, fundamental, mora, gap, bright, attack, stress = VOICES[role]
    parts, time = [], 0.0
    tokens = reading.split()
    punctuation = {',': .15, '.': .25, '?': .21, '!': .24}
    for i, token in enumerate(tokens):
        if token in punctuation:
            time += punctuation[token]
            continue
        vowel = next(letter for letter in reversed(token) if letter in VOWELS)
        accent = int(token[-1]) - 3
        pitch = fundamental * 2 ** ((accent * stress + (i % 3 - 1) * .26) / 12)
        end_punctuation = tokens[i + 1] if i + 1 < len(tokens) else '.'
        bend = {'?': 1.28, '.': .78, ',': .94, '!': 1.12}.get(end_punctuation, 1.04 - i % 4 * .04)
        dur = mora * (.87 + (i % 4) * .074)
        if end_punctuation in punctuation:
            dur *= 1.20
        f1, f2 = VOWELS[vowel]
        onset = token[0]
        strength = .26 + accent * .016
        parts.append(tone(round(pitch, 2), round(pitch * bend, 2), round(dur, 3),
                          round(strength, 3), 'triangle', round(time, 3), attack))
        for harmonic, gain in [(2, .085), (max(3, min(9, round(f1 / pitch))), .093),
                               (max(6, min(14, round(f2 / pitch))), .048)]:
            start = pitch * harmonic
            parts.append(tone(round(start, 2), round(start * bend, 2), round(dur * .92, 3),
                              round(gain * bright, 4), 'sine', round(time + .006, 3), attack))
        if onset in 'stjzgch':
            parts.append(noise(.027 if onset in 'tg' else .041, round(.043 * bright, 4), round(time, 3)))
        time += dur + gap
    return dict(gain=.79, partials=parts)


AMBIENCE = [
    ('front-day', '前街白天', '树叶、街角鸟叫和远处的街底'),
    ('back-day', '后街白天', '浅风、树叶与间隔较远的鸟叫'),
    ('street-night', '街区夜里', '晚风、虫鸣和远街的低频底声'),
    ('rain-street', '街上落雨', '近处雨点和远处持续雨幕'),
    ('rain-awning', '屋檐下听雨', '闷一点的雨幕、屋檐集中滴水'),
    ('snow-street', '雪天街道', '稀疏的风与极低的街底'),
    ('bakery-room', '营业中的面包房', '烤炉和室内轻微空气声'),
    ('home-room', '小屋室内', '窗缝的风和低声挂钟'),
    ('pond', '池塘水边', '水面的颗粒、草间虫鸣和岸边轻响'),
    ('bus-cabin', '行驶中的公交', '车厢低频、车底振动和车窗风声'),
]
