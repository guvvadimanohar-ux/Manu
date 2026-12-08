import struct
import json
import os
import shutil

GLB_PATH = 'web/public/models/me.glb'
GLB_BAK = 'web/public/models/me.glb.bak'
NEW_SHEET1 = 'new_stickers/sheet1.webp'
NEW_SHEET2 = 'new_stickers/sheet2.webp'

def pad4(data, pad_char=b'\x00'):
    rem = len(data) % 4
    if rem != 0:
        return data + pad_char * (4 - rem)
    return data

def main():
    if not os.path.exists(GLB_BAK):
        print(f'Backing up {GLB_PATH} to {GLB_BAK}...')
        shutil.copyfile(GLB_PATH, GLB_BAK)
    
    with open(GLB_BAK, 'rb') as f:
        magic, version, file_length = struct.unpack('<4sII', f.read(12))
        assert magic == b'glTF' and version == 2
        
        chunk0_len, chunk0_type = struct.unpack('<I4s', f.read(8))
        assert chunk0_type == b'JSON'
        json_bytes = f.read(chunk0_len)
        gltf = json.loads(json_bytes.decode('utf-8'))
        
        chunk1_len, chunk1_type = struct.unpack('<I4s', f.read(8))
        assert chunk1_type == b'BIN\x00'
        bin_data = f.read(chunk1_len)

    buffer_views = gltf['bufferViews']
    
    # Read replacement images
    with open(NEW_SHEET1, 'rb') as f:
        sheet1_bytes = f.read()
    with open(NEW_SHEET2, 'rb') as f:
        sheet2_bytes = f.read()
    
    print(f'Original bv[13] len: {buffer_views[13]["byteLength"]}, new: {len(sheet1_bytes)}')
    print(f'Original bv[20] len: {buffer_views[20]["byteLength"]}, new: {len(sheet2_bytes)}')

    # Sort buffer views by byteOffset to be 100% sure we reconstruct the buffer linearly
    sorted_bv_indices = sorted(range(len(buffer_views)), key=lambda i: buffer_views[i].get('byteOffset', 0))
    
    new_bin_data = bytearray()
    
    for idx in sorted_bv_indices:
        bv = buffer_views[idx]
        old_offset = bv.get('byteOffset', 0)
        old_len = bv['byteLength']
        
        # Align new_bin_data to 4 bytes
        pad = (4 - (len(new_bin_data) % 4)) % 4
        if pad:
            new_bin_data.extend(b'\x00' * pad)
            
        new_offset = len(new_bin_data)
        
        if idx == 13: # Sheet 1 (贴纸)
            data_to_write = sheet1_bytes
        elif idx == 20: # Sheet 2 (贴纸2)
            data_to_write = sheet2_bytes
        else:
            data_to_write = bin_data[old_offset:old_offset + old_len]
            
        new_bin_data.extend(data_to_write)
        
        # Update bufferView record in gltf
        bv['byteOffset'] = new_offset
        bv['byteLength'] = len(data_to_write)
        
    # Pad final binary chunk to 4 bytes
    pad_bin = (4 - (len(new_bin_data) % 4)) % 4
    if pad_bin:
        new_bin_data.extend(b'\x00' * pad_bin)
        
    gltf['buffers'][0]['byteLength'] = len(new_bin_data)
    
    # Encode JSON
    new_json_str = json.dumps(gltf, separators=(',', ':'))
    new_json_bytes = new_json_str.encode('utf-8')
    # JSON chunk must be padded with spaces (0x20)
    pad_json = (4 - (len(new_json_bytes) % 4)) % 4
    if pad_json:
        new_json_bytes += b' ' * pad_json
        
    new_chunk0_len = len(new_json_bytes)
    new_chunk1_len = len(new_bin_data)
    new_total_len = 12 + 8 + new_chunk0_len + 8 + new_chunk1_len
    
    with open(GLB_PATH, 'wb') as f:
        # Header (12 bytes)
        f.write(struct.pack('<4sII', b'glTF', 2, new_total_len))
        # Chunk 0 (JSON)
        f.write(struct.pack('<I4s', new_chunk0_len, b'JSON'))
        f.write(new_json_bytes)
        # Chunk 1 (BIN)
        f.write(struct.pack('<I4s', new_chunk1_len, b'BIN\x00'))
        f.write(new_bin_data)
        
    print(f'Successfully updated {GLB_PATH}! New file size: {new_total_len} bytes.')

if __name__ == '__main__':
    main()
