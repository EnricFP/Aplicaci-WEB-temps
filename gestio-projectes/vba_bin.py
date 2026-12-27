"""Genera un vbaProject.bin (MS-OVBA dins d'un contenidor MS-CFB) a partir de codi font VBA."""
import struct, uuid
u16 = lambda v: struct.pack('<H', v)
u32 = lambda v: struct.pack('<I', v)
FREE, END, FATSECT = 0xFFFFFFFF, 0xFFFFFFFE, 0xFFFFFFFD


def compress(data):
    out = bytearray(b'\x01')
    for base in range(0, len(data), 4096):
        chunk = data[base:base + 4096]
        body, pos = bytearray(), 0
        while pos < len(chunk):
            flags, group = 0, bytearray()
            for bit in range(8):
                if pos >= len(chunk):
                    break
                bits = 4
                while (1 << bits) < pos:
                    bits += 1
                maxlen = min((0xFFFF >> bits) + 3, len(chunk) - pos)
                best, off = 0, 0
                if maxlen >= 3:
                    lo, hi = 3, maxlen
                    while lo <= hi:                       # cerca binària de la coincidència més llarga
                        L = (lo + hi) // 2
                        p = chunk.rfind(chunk[pos:pos + L], 0, pos + L - 1)
                        if p >= 0:
                            best, off, lo = L, pos - p, L + 1
                        else:
                            hi = L - 1
                if best:
                    group += u16(((off - 1) << (16 - bits)) | (best - 3))
                    flags |= 1 << bit
                    pos += best
                else:
                    group.append(chunk[pos])
                    pos += 1
            body.append(flags)
            body += group
        if len(body) > 4096:
            out += u16(0x3FFF) + chunk.ljust(4096, b'\0')
        else:
            out += u16(0xB000 | (len(body) - 1)) + body
    return bytes(out)


def encrypt(data, projid, seed):
    key = sum(projid.encode()) & 0xFF
    out = [seed, seed ^ 2, seed ^ key]
    un, e1, e2 = key, out[2], out[1]
    for b in bytes((seed & 6) // 2) + u32(len(data)) + data:
        enc = b ^ ((e2 + un) & 0xFF)
        out.append(enc)
        e2, e1, un = e1, enc, b
    return bytes(out).hex().upper()


def cfb(tree):
    """tree: dict nom -> bytes | dict"""
    ents = []                                             # [nom, tipus, dades, esq, dreta, fill, color]

    def add(name, node):
        i = len(ents)
        ents.append([name, 1 if isinstance(node, dict) else 2, node, FREE, FREE, FREE, 1])
        if isinstance(node, dict):
            kids = [add(k, v) for k, v in node.items()]
            kids.sort(key=lambda k: (len(ents[k][0]), ents[k][0].upper()))
            depth = len(kids).bit_length()
            perfect = len(kids) == (1 << depth) - 1

            def build(ks, d):
                if not ks:
                    return FREE
                m = len(ks) // 2
                e = ents[ks[m]]
                e[3], e[4] = build(ks[:m], d + 1), build(ks[m + 1:], d + 1)
                e[6] = 0 if d == depth and not perfect else 1
                return ks[m]
            ents[i][5] = build(kids, 1)
        return i
    add('Root Entry', tree)
    ents[0][1] = 5
    fat, sectors, minifat, mini = [], [], [], bytearray()

    def store(data):
        if not data:
            return END
        start, n = len(sectors), -(-len(data) // 512)
        for k in range(n):
            sectors.append(data[k * 512:(k + 1) * 512].ljust(512, b'\0'))
            fat.append(start + k + 1 if k < n - 1 else END)
        return start
    info = {}
    for i, e in enumerate(ents):
        if e[1] != 2:
            continue
        d = bytes(e[2])
        if len(d) >= 4096:
            info[i] = (store(d), len(d))
        elif d:
            s, n = len(minifat), -(-len(d) // 64)
            minifat += [s + k + 1 if k < n - 1 else END for k in range(n)]
            mini += d.ljust(n * 64, b'\0')
            info[i] = (s, len(d))
        else:
            info[i] = (END, 0)
    info[0] = (store(bytes(mini)), len(mini))
    mf = b''.join(map(u32, minifat))
    mf += b'\xff' * (-len(mf) % 512)
    mfstart = store(mf)
    dirb = b''
    for i, e in enumerate(ents):
        nm = (e[0] + '\0').encode('utf-16le')
        s, n = info.get(i, (0, 0))
        dirb += (nm.ljust(64, b'\0') + u16(len(nm)) + bytes([e[1], e[6]]) + u32(e[3]) + u32(e[4]) + u32(e[5])
                 + bytes(16) + bytes(4) + bytes(16) + u32(s) + u32(n) + u32(0))
    while len(dirb) % 512:
        dirb += bytes(68) + b'\xff' * 12 + bytes(48)
    dirstart = store(dirb)
    nf = 1
    while (len(fat) + nf) * 4 > nf * 512:
        nf += 1
    assert nf <= 109
    fs = list(range(len(fat), len(fat) + nf))
    fat += [FATSECT] * nf
    fat += [FREE] * (nf * 128 - len(fat))
    head = (bytes.fromhex('D0CF11E0A1B11AE1') + bytes(16) + u16(0x3E) + u16(3) + u16(0xFFFE) + u16(9) + u16(6) + bytes(6)
            + u32(0) + u32(nf) + u32(dirstart) + u32(0) + u32(4096) + u32(mfstart) + u32(len(mf) // 512) + u32(END) + u32(0)
            + b''.join(map(u32, fs + [FREE] * (109 - nf))))
    return head + b''.join(sectors) + b''.join(map(u32, fat))


def build(modules):
    """modules: llista de (nom, 'workbook'|'sheet'|'module', codi)"""
    mbcs = lambda s: s.encode('cp1252')
    rec = lambda i, d=b'': u16(i) + u32(len(d)) + d
    both = lambda a, b, s: rec(a, mbcs(s)) + rec(b, s.encode('utf-16le'))
    libid = mbcs(r'*\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\Windows\System32\stdole2.tlb#OLE Automation')
    d = (rec(1, u32(1)) + rec(2, u32(0x409)) + rec(0x14, u32(0x409)) + rec(3, u16(1252)) + rec(4, b'VBAProject')
         + rec(5) + rec(0x40) + rec(6) + rec(0x3D) + rec(7, u32(0)) + rec(8, u32(0))
         + u16(9) + u32(4) + u32(1) + u16(1) + rec(0xC) + rec(0x3C)
         + both(0x16, 0x3E, 'stdole') + rec(0xD, u32(len(libid)) + libid + u32(0) + u16(0))
         + rec(0xF, u16(len(modules))) + rec(0x13, u16(0xFFFF)))
    vba, lines, wm = {}, [], b''
    for name, kind, code in modules:
        att = f'Attribute VB_Name = "{name}"\n'
        if kind != 'module':
            att += ('Attribute VB_Base = "0{000208%s-0000-0000-C000-000000000046}"\n' % ('19' if kind == 'workbook' else '20')
                    + 'Attribute VB_GlobalNameSpace = False\nAttribute VB_Creatable = False\nAttribute VB_PredeclaredId = True\n'
                      'Attribute VB_Exposed = True\nAttribute VB_TemplateDerived = False\nAttribute VB_Customizable = True\n')
        src = (att + code).replace('\r\n', '\n').replace('\n', '\r\n')
        vba[name] = compress(mbcs(src))
        d += (both(0x19, 0x47, name) + both(0x1A, 0x32, name) + rec(0x1C) + rec(0x48) + rec(0x31, u32(0)) + rec(0x1E, u32(0))
              + rec(0x2C, u16(0xFFFF)) + rec(0x21 if kind == 'module' else 0x22) + rec(0x2B))
        lines.append(f'Module={name}' if kind == 'module' else f'Document={name}/&H00000000')
        wm += mbcs(name) + b'\0' + name.encode('utf-16le') + b'\0\0'
    d += rec(0x10)
    pid = '{' + str(uuid.uuid5(uuid.NAMESPACE_DNS, 'gestio-projectes')).upper() + '}'
    proj = [f'ID="{pid}"'] + lines + [
        'Name="VBAProject"', 'HelpContextID="0"', 'VersionCompatible32="393222000"',
        f'CMG="{encrypt(bytes(4), pid, 0x35)}"', f'DPB="{encrypt(bytes(1), pid, 0x6A)}"', f'GC="{encrypt(bytes([255]), pid, 0x9F)}"',
        '', '[Host Extender Info]', '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000',
        '', '[Workspace]'] + [f'{m[0]}=0, 0, 0, 0, C' for m in modules] + ['']
    vba['_VBA_PROJECT'] = bytes.fromhex('CC61FFFF000000')
    vba['dir'] = compress(d)
    return cfb({'VBA': vba, 'PROJECT': mbcs('\r\n'.join(proj)), 'PROJECTwm': wm + b'\0\0'})
