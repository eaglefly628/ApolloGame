#!/usr/bin/env python3
"""Compile the approved resident tables; personal knowledge is curated, not broadcast.

Run from any directory. --check validates without rewriting content.json.
Only this generator and library/game628-life-slice/content.json belong to this task.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCE = "docs/design/game628/town-residents.md"
REVIEWED_SOURCE_SHA256 = "c0b3bcd600025a450553fd8e3650b04a6fcc4f0985f0ac0ad04d469db5da5700"
OUTPUT = ROOT / "library/game628-life-slice/content.json"


def rid(number: int) -> str:
    return f"resident-{number:02d}"


# These are each person's witnessed/heard portion, manually checked against the
# source history row. Neither co-presence nor a relationship grants the archive.
# In particular: Sylvie has the repair message, Leon only the last chess moves,
# Mira has no dog-care memory, and Arthur has no bus-journey memory.
KNOWN = {
    "history-01": {
        3: ["我替启明留过全麦，他后来来取了。"],
        8: ["代班那天，桂兰替我留了全麦，我后来去取了。", "我记得当时自己很窘。"],
    },
    "history-02": {
        8: ["露米替我的旧车调过车链，留有维修单。", "那次维修救了我的早班。"],
        19: ["我给启明的旧车调过车链，有维修单。", "他临走说下次再查异响。"],
    },
    "history-03": {
        3: ["露米修好了面包房的旧送货车。", "第二天我问过三次，又送了她一块甜面包。"],
        19: ["我修好了桂兰面包房的旧送货车。", "桂兰第二天问了三次，又送来一块甜面包。"],
    },
    "history-04": {
        8: ["我和诺拉换过早班。"],
        9: ["我和启明换过早班。", "我把排班表交给了少川。"],
        10: ["我收到诺拉提交的排班表，知道她和启明换过早班。"],
    },
    "history-05": {
        3: ["我在后街棋桌输给伯安，拍下了那次局面。"],
        8: ["我到后街棋桌时已经晚了，只看见最后几步。", "我跟伯安说过改天再下。"],
        16: ["桂兰在后街棋桌输给我，并拍了局面。", "启明来得晚，跟我提过改天再下。"],
    },
    "history-06": {
        5: ["苏曼请我把猫咖送货车送去露米那里修。", "我知道那次约好的取车时段。"],
        7: ["我请米拉把猫咖送货车送修。", "我收到的口信是车已经修好了。"],
        19: ["米拉送来的猫咖送货车是车篮松动，我保留了实际故障记录。"],
    },
    "history-07": {
        3: ["伊芙问过我能否换班，她要去书屋。"],
        6: ["我问过桂兰能否换班，去书屋听焦砚介绍乐谱。", "我在找入门吉他谱。"],
        20: ["伊芙来书屋听我介绍乐谱，她在找入门吉他谱。"],
    },
    "history-08": {
        1: ["柯静从我的水果铺收走过快熟透的梨。"],
        2: ["我借出煮锅，后来见到了果酱成品。", "我留了一碗给晚班的人。"],
        24: ["我从晓蔓的水果铺收了快熟透的梨，在共享厨房试做果酱。", "志宁借出了煮锅。"],
    },
    "history-09": {
        4: ["素琴来找我配窗帘环，我知道卖给她的是哪些环。"],
        15: ["我找万春配过窗帘环。", "我托云舟把租屋的窗框修好，房屋交接有记录可查。"],
        25: ["素琴托我修过租屋窗框，我知道修的是哪扇窗。"],
    },
    "history-10": {
        11: ["水生向我报告河边长椅松动。", "我找云舟实地看过，修好前仍要贴出座椅提醒。"],
        21: ["我发现河边长椅有松动，告诉了东帆。"],
        25: ["东帆找我实地看过河边松动的长椅。"],
    },
    "history-11": {
        10: ["西莉亚向我核实过新版站牌。"],
        17: ["我向少川核实新版站牌，向薇拉借了站牌照片。", "我播出过一次线路说明。"],
        18: ["西莉亚向我借过站牌照片。"],
    },
    "history-12": {
        4: ["尼可把一盒旧招牌照片送到杂货铺，等成栋下班来领。"],
        12: ["我把一盒旧招牌照片送到杂货铺，让成栋下班来领。"],
        13: ["我领过寄到杂货铺的旧招牌照片。", "我请侄女露米看看盒里那块旧修车牌。"],
        19: ["叔叔成栋请我看过盒里的旧修车牌。"],
    },
    "history-13": {
        14: ["我和菲比把几盆花移到屋檐下避雨，留有管理记录。", "薇拉帮我们拍了搬前搬后的照片。"],
        18: ["我帮茉莉和菲比拍了花盆搬到屋檐下前后的照片。"],
        26: ["我和茉莉把几盆花移到屋檐下避雨，留有管理记录。", "薇拉帮我们拍了搬前搬后的照片。"],
    },
    "history-14": {
        11: ["我和凯在公园试过绕行路线。"],
        20: ["艾拉从书屋借过观鸟册。"],
        22: ["我从焦砚的书屋借过观鸟册。"],
        23: ["我和东帆在公园试过绕行路线。"],
    },
    "history-15": {
        5: ["塔莉给猫咖怕生的猫留过运输篮，这一段由我经手。"],
        8: ["塔莉在我轮班那天帮我照顾过狗。"],
        27: ["我给猫咖怕生的猫留过运输篮，和米拉交接。", "我在启明轮班日帮他照顾过狗。"],
    },
    "history-16": {
        15: ["我替克莱尔量过椅子的摆放位置。", "我知道那把椅子是给谁留的，这件事只有我和克莱尔知道。"],
        20: ["克莱尔在书屋打听过耐用的椅子。"],
        28: ["我在书屋打听过耐用的椅子。", "素琴替我量过摆放位置，只有我和她知道椅子是给谁留的。"],
    },
    "history-17": {
        6: ["我去猫咖看过泽恩弹琴，问过他该怎么买第一把琴。"],
        7: ["我同意泽恩在猫咖安静时弹一两首。"],
        29: ["苏曼同意我在猫咖安静时弹一两首。", "伊芙来看过，还问过我该怎么买第一把琴。"],
    },
    "history-18": {
        2: ["择远那天来得晚，吃了我留的一碗汤。"],
        9: ["择远晚班后坐过我的车。"],
        30: ["晚班后我坐了诺拉的车，下车到面馆吃了志宁留的一碗汤。"],
    },
}


def rows(text: str) -> list[list[str]]:
    return [[cell.strip() for cell in line.strip().strip("|").split("|")]
            for line in text.splitlines() if line.startswith("| ")]


def compile_content() -> dict:
    source_path = ROOT / SOURCE
    source_sha256 = hashlib.sha256(source_path.read_bytes()).hexdigest()
    assert source_sha256 == REVIEWED_SOURCE_SHA256, "resident source changed; re-review personal knowledge before regenerating"
    text = source_path.read_text(encoding="utf-8")
    table = rows(text)
    residents = []
    for row in table:
        if not re.fullmatch(r"resident-\d{2}", row[0]):
            continue
        identity, birthday, name, en, age_role, home, schedule, personality = row
        age = re.fullmatch(r"(\d+)，(.+)", age_role)
        assert age, age_role
        residents.append(dict(id=identity, birthday=int(birthday), name=name,
                              en=en, age=int(age[1]), home=home,
                              schedule=schedule, personality=personality))

    # Defaults are parsed from the authoritative table, not copied numeric rules.
    defaults = {}
    for row in table:
        if len(row) == 2 and re.fullmatch(r"\d+／\d+／\d+", row[1]):
            defaults[row[0]] = tuple(map(int, row[1].split("／")))
    assert len(defaults) == 4
    history = []
    relations = {}
    for row in table:
        if not re.fullmatch(r"history-\d{2}", row[0]):
            continue
        identity, before, connections, summary = row
        day = re.fullmatch(r"(\d+) 个镇内日前", before)
        assert day, before
        participants = set()
        for connection in connections.split("；"):
            match = re.fullmatch(r"(\d+) \S+ ↔ (\d+) \S+，(.+)", connection)
            assert match, connection
            left, right = rid(int(match[1])), rid(int(match[2]))
            participants.update((left, right))
            values = defaults[match[3]]
            for origin, target in ((left, right), (right, left)):
                key = (origin, target)
                assert key not in relations, key
                relations[key] = dict(from_=origin, to=target,
                                      familiarity=values[0], affection=values[1],
                                      trust=values[2], evidence=[identity])
        known = {rid(person): facts for person, facts in sorted(KNOWN[identity].items())}
        assert set(known) == participants, identity
        history.append(dict(id=identity, relativeDaysBeforeStart=int(day[1]),
                            participants=sorted(participants), summary=summary,
                            known=known))

    # The six short names below only resolve the source's directional override
    # table. Identity continues to be the immutable resident ID, not birthday.
    short_names = {"桂兰": rid(3), "启明": rid(8), "露米": rid(19)}
    overridden = set()
    for row in table:
        if len(row) != 3 or " → " not in row[0]:
            continue
        left, right = row[0].split(" → ")
        key = (short_names[left], short_names[right])
        values = tuple(map(int, row[1].split("／")))
        assert key in relations and key not in overridden
        relations[key].update(familiarity=values[0], affection=values[1], trust=values[2])
        overridden.add(key)
    assert len(overridden) == 6
    relation_rows = []
    for key in sorted(relations):
        relation = relations[key]
        relation_rows.append({"from": relation.pop("from_"), **relation})
    data = {
        "provenance": {
            "sources": [{"path": SOURCE, "sha256": source_sha256}],
            "generator": "handoffs/game628-life-slice-20261201/generate-content.py",
            "knowledgeMethod": "人工核照每条前史，按本人亲历或已收到的口信分配；不广播事件全文。",
            "birthdaySemantics": "居民表默认生日号；玩家开档换号由运行时分配，stable ID 不变。",
            "relationPairs": 35,
            "directionalOverrides": 6,
        },
        "residents": residents,
        "history": history,
        "relations": relation_rows,
    }
    validate(data)
    return data


def validate(data: dict) -> None:
    residents, history, relations = (data[key] for key in ("residents", "history", "relations"))
    ids = {person["id"] for person in residents}
    histories = {event["id"]: event for event in history}
    assert len(residents) == len(ids) == 30
    assert ids == {rid(i) for i in range(1, 31)}
    assert {person["birthday"] for person in residents} == set(range(1, 31))
    assert len(history) == len(histories) == 18
    assert set(histories) == {f"history-{i:02d}" for i in range(1, 19)}
    assert len(relations) == 70
    pairs = {(relation["from"], relation["to"]) for relation in relations}
    assert len(pairs) == 70
    assert len({tuple(sorted(pair)) for pair in pairs}) == 35
    for event in history:
        participants = set(event["participants"])
        assert len(participants) == len(event["participants"])
        assert participants <= ids and set(event["known"]) == participants
        assert isinstance(event["relativeDaysBeforeStart"], int) and event["relativeDaysBeforeStart"] > 0
        for facts in event["known"].values():
            assert facts and len(set(facts)) == len(facts)
            assert all(isinstance(fact, str) and fact.strip() and fact != event["summary"] for fact in facts)
    for relation in relations:
        left, right = relation["from"], relation["to"]
        assert left in ids and right in ids and left != right
        assert (right, left) in pairs
        assert 0 <= relation["familiarity"] <= 100 and 0 <= relation["trust"] <= 100
        assert -100 <= relation["affection"] <= 100
        assert relation["evidence"] and len(set(relation["evidence"])) == len(relation["evidence"])
        for evidence in relation["evidence"]:
            assert evidence in histories and {left, right} <= set(histories[evidence]["participants"])
    # Scope regression checks: these roles did not witness each other's details.
    assert not any("车篮" in fact for fact in histories["history-06"]["known"][rid(7)])
    assert not any("狗" in fact for fact in histories["history-15"]["known"][rid(5)])
    assert not any("猫" in fact for fact in histories["history-15"]["known"][rid(8)])
    assert not any("汤" in fact for fact in histories["history-18"]["known"][rid(9)])
    assert not any("诺拉" in fact for fact in histories["history-18"]["known"][rid(2)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate deterministic checked-in output without writing")
    args = parser.parse_args()
    content = compile_content()
    encoded = json.dumps(content, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        assert OUTPUT.read_text(encoding="utf-8") == encoded, "content.json is not the deterministic generated output"
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(encoded, encoding="utf-8")
    print(json.dumps({"residents": len(content["residents"]), "history": len(content["history"]),
                      "directedRelations": len(content["relations"]), "relationPairs": 35,
                      "directionalOverrides": 6, "sha256": hashlib.sha256(encoded.encode()).hexdigest()}, ensure_ascii=False))
