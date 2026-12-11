@tool
class_name PxBinaryParser
extends RefCounted

const ARTWORK_HEADER_SIZE := 64
const ENTRY_HEADER_SIZE := 16
const GROUP_HEADER_SIZE := 32
const LAYER_HEADER_SIZE := 32
const FRAME_HEADER_SIZE := 32
const FRAME_CONTENT_HEADER_SIZE := 32
const REF_LAYER_HEADER_SIZE := 32
const SYMMETRY_HEADER_SIZE := 16
const TAG_HEADER_SIZE := 16
const TILESET_HEADER_SIZE := 32
const TILEMAP_LAYER_HEADER_SIZE := 32
const TILEMAP_CONTENT_HEADER_SIZE := 32

const COLOR_DEPTH_RGBA8 := 0
const COLOR_DEPTH_INDEXED8 := 1

const ENTRY_TYPE_RASTER := 0
const ENTRY_TYPE_GROUP := 1
const ENTRY_TYPE_REFERENCE := 2
const ENTRY_TYPE_TILEMAP := 3
const ENTRY_TYPE_MAGIC := 4


class BinaryReader:
	extends RefCounted
	var _data: PackedByteArray
	var _pos: int
	var _limit: int

	func _init(data: PackedByteArray, start: int = 0, end: int = -1) -> void:
		_data = data
		_pos = clampi(start, 0, data.size())
		_limit = data.size() if end < 0 else clampi(end, _pos, data.size())

	func remaining() -> int:
		return maxi(0, _limit - _pos)

	func sub_reader(length: int) -> BinaryReader:
		var actual := mini(remaining(), maxi(0, length))
		var child := BinaryReader.new(_data, _pos, _pos + actual)
		_pos += actual
		return child

	func skip(length: int) -> void:
		_pos = mini(_limit, _pos + maxi(0, length))

	func read_u8(fallback: int = 0) -> int:
		if remaining() < 1:
			return fallback
		var v := _data[_pos]
		_pos += 1
		return v

	func read_u16(fallback: int = 0) -> int:
		if remaining() < 2:
			return fallback
		var v := _data.decode_u16(_pos)
		_pos += 2
		return v

	func read_i16(fallback: int = 0) -> int:
		if remaining() < 2:
			return fallback
		var v := _data.decode_s16(_pos)
		_pos += 2
		return v

	func read_u32(fallback: int = 0) -> int:
		if remaining() < 4:
			return fallback
		var v := _data.decode_u32(_pos)
		_pos += 4
		return v

	func read_u64(fallback: int = 0) -> int:
		if remaining() < 8:
			return fallback
		var v := _data.decode_u64(_pos)
		_pos += 8
		return v

	func read_f16(fallback: float = 0.0) -> float:
		if remaining() < 2:
			return fallback
		return PxBinaryParser.f16_to_float(read_u16())

	func read_bytes(length: int) -> PackedByteArray:
		var actual := mini(remaining(), maxi(0, length))
		if actual <= 0:
			return PackedByteArray()
		var out := _data.slice(_pos, _pos + actual)
		_pos += actual
		return out

	func read_utf8(length: int) -> String:
		if length <= 0:
			return ""
		return read_bytes(length).get_string_from_utf8()

	func read_length_prefixed_string(fallback: String = "") -> String:
		if remaining() < 2:
			return fallback
		var length := read_u16()
		return read_utf8(length)


static func f16_to_float(bits: int) -> float:
	var sign_bit := -1.0 if (bits & 0x8000) != 0 else 1.0
	var exp := (bits >> 10) & 0x1F
	var mant := bits & 0x03FF
	if exp == 0:
		return sign_bit * (float(mant) / 1024.0) * pow(2.0, -14.0)
	if exp == 31:
		return 0.0 if mant != 0 else sign_bit * INF
	return sign_bit * (1.0 + float(mant) / 1024.0) * pow(2.0, float(exp - 15))


static func parse_px(bytes: PackedByteArray) -> Dictionary:
	if bytes.size() < 72:
		return {"error": "Invalid .px file: header too small"}

	var r := BinaryReader.new(bytes)
	var header := r.sub_reader(ARTWORK_HEADER_SIZE)
	var _total_size := header.read_u64()
	var doc_id_len := header.read_u8()
	var compat_version := header.read_u16()

	var doc_id := r.read_utf8(doc_id_len)
	var width := maxi(1, r.read_u32(32))
	var height := maxi(1, r.read_u32(32))

	# Root entries
	var root_count := r.read_u64(0)
	var root_entries: Array = []
	for i in range(root_count):
		if r.remaining() < ENTRY_HEADER_SIZE:
			break
		root_entries.append(_read_entry_model(r))

	# Groups
	var group_count := r.read_u64(0)
	var groups: Dictionary = {}
	var mask_ids: Dictionary = {}
	for i in range(group_count):
		if r.remaining() < GROUP_HEADER_SIZE:
			break
		var gh := r.sub_reader(GROUP_HEADER_SIZE)
		var g_size := gh.read_u32()
		var id_len := gh.read_u8()
		var name_len := gh.read_u8()
		var gc := r.sub_reader(g_size)
		var gid := gc.read_utf8(id_len)
		var gname := gc.read_utf8(name_len)
		var child_count := gc.read_u64(0)
		var children: Array[String] = []
		for c in range(child_count):
			if gc.remaining() < ENTRY_HEADER_SIZE:
				break
			children.append(_read_entry_model(gc)["id"])
		var g_opacity := clampf(gc.read_f16(1.0), 0.0, 1.0)
		var g_visible := gc.read_u8(1) != 0
		var g_locked := gc.read_u8(0) != 0
		gc.read_u8(0) # selected
		var g_alpha_lock := gc.read_u8(0) != 0
		var _g_expanded := gc.read_u8(1) != 0
		var crop_count := gc.read_u64(0)
		var crop_ids: Array[String] = []
		for k in range(crop_count):
			if gc.remaining() < ENTRY_HEADER_SIZE:
				break
			var mid: String = _read_entry_model(gc)["id"]
			crop_ids.append(mid)
			mask_ids[mid] = "cropping"
		var clip_count := gc.read_u64(0)
		var clip_ids: Array[String] = []
		for k in range(clip_count):
			if gc.remaining() < ENTRY_HEADER_SIZE:
				break
			var mid: String = _read_entry_model(gc)["id"]
			clip_ids.append(mid)
			mask_ids[mid] = "clipping"
		groups[gid] = {
			"id": gid,
			"name": gname,
			"children": children,
			"opacity": g_opacity,
			"visible": g_visible,
			"locked": g_locked,
			"alpha_lock": g_alpha_lock,
			"crop_ids": crop_ids,
			"clip_ids": clip_ids,
		}

	# Regular Layers
	var layer_count := r.read_u64(0)
	var layers: Dictionary = {}
	var max_frames := 1
	var frame_durations: Array[int] = []
	for i in range(layer_count):
		if r.remaining() < LAYER_HEADER_SIZE:
			break
		var lh := r.sub_reader(LAYER_HEADER_SIZE)
		var l_size := lh.read_u32()
		var id_len := lh.read_u8()
		var name_len := lh.read_u8()
		var lc := r.sub_reader(l_size)
		var lid := lc.read_utf8(id_len)
		var lname := lc.read_utf8(name_len)
		var f_count := lc.read_u64(0)
		var frames: Array = []
		for f in range(f_count):
			if lc.remaining() < FRAME_HEADER_SIZE:
				break
			var fm := _read_frame_model(lc, f)
			frames.append(fm)
			if f >= frame_durations.size():
				frame_durations.append(fm["duration_ms"])
		max_frames = maxi(max_frames, frames.size())
		var l_opacity := clampf(lc.read_f16(1.0), 0.0, 1.0)
		var l_visible := lc.read_u8(1) != 0
		var l_locked := lc.read_u8(0) != 0
		lc.read_u8(0) # selected
		var l_alpha_lock := lc.read_u8(0) != 0
		var l_blend_code := lc.read_u16(0)
		var _link_dup := lc.read_u8(0) != 0 if lc.remaining() >= 1 else false
		var crop_ids: Array[String] = []
		var clip_ids: Array[String] = []
		if lc.remaining() >= 8:
			var crop_count := lc.read_u64(0)
			for k in range(crop_count):
				if lc.remaining() < ENTRY_HEADER_SIZE:
					break
				var mid: String = _read_entry_model(lc)["id"]
				crop_ids.append(mid)
				mask_ids[mid] = "cropping"
		if lc.remaining() >= 8:
			var clip_count := lc.read_u64(0)
			for k in range(clip_count):
				if lc.remaining() < ENTRY_HEADER_SIZE:
					break
				var mid: String = _read_entry_model(lc)["id"]
				clip_ids.append(mid)
				mask_ids[mid] = "clipping"
		layers[lid] = {
			"id": lid,
			"name": lname,
			"frames": frames,
			"opacity": l_opacity,
			"visible": l_visible,
			"locked": l_locked,
			"alpha_lock": l_alpha_lock,
			"blend_code": l_blend_code,
			"crop_ids": crop_ids,
			"clip_ids": clip_ids,
		}

	if frame_durations.is_empty():
		frame_durations.append(100)

	# FrameContents
	var fc_count := r.read_u64(0)
	var frame_contents: Dictionary = {}
	for i in range(fc_count):
		if r.remaining() < FRAME_CONTENT_HEADER_SIZE:
			break
		var fch := r.sub_reader(FRAME_CONTENT_HEADER_SIZE)
		var content_size := fch.read_u64()
		var id_len := fch.read_u8()
		var uncompressed_len := fch.read_u32()
		var compressed_len := fch.read_u32()
		var fcc := r.sub_reader(content_size)
		var cid := fcc.read_utf8(id_len)
		var compressed := PackedByteArray()
		if fcc.remaining() == compressed_len:
			compressed = fcc.read_bytes(compressed_len)
		elif fcc.remaining() >= compressed_len + 8:
			var arr_len := fcc.read_u64()
			compressed = fcc.read_bytes(arr_len)
		else:
			compressed = fcc.read_bytes(fcc.remaining())
		var raw := PackedByteArray()
		if compressed.size() > 0 and uncompressed_len > 0:
			raw = compressed.decompress(uncompressed_len, FileAccess.COMPRESSION_DEFLATE)
		if raw.size() < uncompressed_len:
			raw.resize(uncompressed_len)
		frame_contents[cid] = raw

	# Palette (4 bytes RGBA each)
	var palette_count := r.read_u64(0)
	var palette: Array[Color] = []
	for i in range(palette_count):
		if r.remaining() < 4:
			break
		var pr := r.read_u8()
		var pg := r.read_u8()
		var pb := r.read_u8()
		var pa := r.read_u8()
		palette.append(Color8(pr, pg, pb, pa))

	# Skip ReferenceLayers
	var ref_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(ref_count):
		if r.remaining() < REF_LAYER_HEADER_SIZE:
			break
		var rlh := r.sub_reader(REF_LAYER_HEADER_SIZE)
		var r_size := rlh.read_u32()
		r.skip(r_size)

	# Skip RefPNGs
	var ref_png_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(ref_png_count):
		if r.remaining() < 8:
			break
		var png_len := r.read_u64()
		r.skip(png_len)

	# Skip SymmetryLines
	var sym_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(sym_count):
		if r.remaining() < SYMMETRY_HEADER_SIZE:
			break
		var sh := r.sub_reader(SYMMETRY_HEADER_SIZE)
		var s_size := sh.read_u32()
		r.skip(s_size)

	# Tags
	var tags: Array = []
	var tag_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(tag_count):
		if r.remaining() < TAG_HEADER_SIZE:
			break
		var th := r.sub_reader(TAG_HEADER_SIZE)
		var t_size := th.read_u32()
		var tid_len := th.read_u8()
		var tname_len := th.read_u8()
		var tc := r.sub_reader(t_size)
		var _tid := tc.read_utf8(tid_len)
		var tname := tc.read_utf8(tname_len)
		var tstart := tc.read_u16(0)
		var tend := tc.read_u16(tstart)
		tc.read_u8(0) # selected
		var tr := tc.read_u8(255)
		var tg := tc.read_u8(255)
		var tb := tc.read_u8(255)
		var ta := tc.read_u8(255)
		var direction := tc.read_u8(0)
		var loop_count := tc.read_u16(0)
		tags.append({
			"name": tname,
			"start": tstart,
			"end": tend,
			"color": Color8(tr, tg, tb, ta),
			"direction": direction,
			"loop_count": loop_count,
		})

	# Skip Tilesets, TilemapLayers, TilemapFrameContents
	var ts_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(ts_count):
		if r.remaining() < TILESET_HEADER_SIZE:
			break
		var tsh := r.sub_reader(TILESET_HEADER_SIZE)
		var t_size := tsh.read_u32()
		r.skip(t_size)

	var tm_layer_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(tm_layer_count):
		if r.remaining() < TILEMAP_LAYER_HEADER_SIZE:
			break
		var tlh := r.sub_reader(TILEMAP_LAYER_HEADER_SIZE)
		var tl_size := tlh.read_u32()
		r.skip(tl_size)

	var tm_content_count := r.read_u64(0) if r.remaining() >= 8 else 0
	for i in range(tm_content_count):
		if r.remaining() < TILEMAP_CONTENT_HEADER_SIZE:
			break
		var tch := r.sub_reader(TILEMAP_CONTENT_HEADER_SIZE)
		var tc_size := tch.read_u64()
		r.skip(tc_size)

	var color_depth := r.read_u8(COLOR_DEPTH_RGBA8) if r.remaining() >= 1 else COLOR_DEPTH_RGBA8

	return {
		"doc_id": doc_id,
		"compat_version": compat_version,
		"width": width,
		"height": height,
		"color_depth": color_depth,
		"root_entries": root_entries,
		"groups": groups,
		"layers": layers,
		"frame_contents": frame_contents,
		"palette": palette,
		"frame_count": max_frames,
		"frame_durations": frame_durations,
		"tags": tags,
		"mask_ids": mask_ids,
	}


static func composite_frame_rgba8(
	parsed: Dictionary,
	frame_idx: int,
	base_index0_transparent: bool = true,
) -> PackedByteArray:
	var width: int = parsed["width"]
	var height: int = parsed["height"]
	var pixel_count := width * height
	var out := PackedByteArray()
	out.resize(pixel_count * 4)

	var root_entries: Array = parsed["root_entries"]
	var root_ids: Array[String] = []
	for entry in root_entries:
		root_ids.append(entry["id"])

	var base_layer_id := root_ids[0] if root_ids.size() > 0 else ""
	_composite_sibling_list(
		parsed,
		root_ids,
		frame_idx,
		out,
		base_layer_id,
		base_index0_transparent,
	)
	return out


static func _composite_sibling_list(
	parsed: Dictionary,
	sibling_ids: Array[String],
	frame_idx: int,
	dest_rgba: PackedByteArray,
	base_layer_id: String,
	base_index0_transparent: bool,
) -> void:
	var width: int = parsed["width"]
	var height: int = parsed["height"]
	var pixel_count := width * height
	var layers: Dictionary = parsed["layers"]
	var groups: Dictionary = parsed["groups"]

	for node_id in sibling_ids:
		if groups.has(node_id):
			var grp: Dictionary = groups[node_id]
			if not grp["visible"] or grp["opacity"] <= 0.0:
				continue
			var grp_buf := PackedByteArray()
			grp_buf.resize(pixel_count * 4)
			var children: Array[String] = []
			for c in grp["children"]:
				children.append(str(c))
			_composite_sibling_list(parsed, children, frame_idx, grp_buf, base_layer_id, base_index0_transparent)
			_apply_cropping_masks(parsed, grp.get("crop_ids", []), frame_idx, grp_buf, base_layer_id, base_index0_transparent)
			_blend_rgba_into(grp_buf, dest_rgba, pixel_count, grp["opacity"], 0, PackedByteArray())
		elif layers.has(node_id):
			var layer: Dictionary = layers[node_id]
			if not layer["visible"] or layer["opacity"] <= 0.0:
				continue
			var layer_buf := _render_layer_rgba8(parsed, layer, frame_idx, base_layer_id, base_index0_transparent)
			if layer_buf.is_empty():
				continue
			_apply_cropping_masks(parsed, layer.get("crop_ids", []), frame_idx, layer_buf, base_layer_id, base_index0_transparent)
			var own_mask := _blend_rgba_into(layer_buf, dest_rgba, pixel_count, layer["opacity"], layer["blend_code"], PackedByteArray())
			for clip_id in layer.get("clip_ids", []):
				if not layers.has(clip_id):
					continue
				var clip_layer: Dictionary = layers[clip_id]
				if not clip_layer["visible"] or clip_layer["opacity"] <= 0.0:
					continue
				var clip_buf := _render_layer_rgba8(parsed, clip_layer, frame_idx, base_layer_id, base_index0_transparent)
				if not clip_buf.is_empty():
					_blend_rgba_into(clip_buf, dest_rgba, pixel_count, clip_layer["opacity"], clip_layer["blend_code"], own_mask)


static func _apply_cropping_masks(
	parsed: Dictionary,
	crop_ids: Array,
	frame_idx: int,
	target_buf: PackedByteArray,
	base_layer_id: String,
	base_index0_transparent: bool,
) -> void:
	var layers: Dictionary = parsed["layers"]
	var pixel_count: int = int(parsed["width"]) * int(parsed["height"])
	for cid in crop_ids:
		if not layers.has(cid):
			continue
		var mask_layer: Dictionary = layers[cid]
		if not mask_layer["visible"]:
			continue
		var mask_buf := _render_layer_rgba8(parsed, mask_layer, frame_idx, base_layer_id, base_index0_transparent)
		if mask_buf.is_empty():
			continue
		for p in range(pixel_count):
			var off := p * 4
			var a := target_buf[off + 3]
			if a == 0:
				continue
			var ma := mask_buf[off + 3]
			target_buf[off + 3] = int(round((float(a) * float(ma)) / 255.0))


static func _render_layer_rgba8(
	parsed: Dictionary,
	layer: Dictionary,
	frame_idx: int,
	base_layer_id: String,
	base_index0_transparent: bool,
) -> PackedByteArray:
	var frames: Array = layer["frames"]
	if frames.is_empty():
		return PackedByteArray()
	var fm: Dictionary = frames[mini(frame_idx, frames.size() - 1)]
	var content_id: String = fm["content_id"]
	var frame_contents: Dictionary = parsed["frame_contents"]
	if not frame_contents.has(content_id):
		return PackedByteArray()
	var raw: PackedByteArray = frame_contents[content_id]
	var width: int = parsed["width"]
	var height: int = parsed["height"]
	var pixel_count := width * height
	var cel_opacity: float = fm["opacity"]
	var color_depth: int = parsed["color_depth"]
	var palette: Array[Color] = parsed["palette"]

	var out := PackedByteArray()
	out.resize(pixel_count * 4)

	if color_depth == COLOR_DEPTH_INDEXED8:
		var is_base_opaque := (layer["id"] == base_layer_id) and (not base_index0_transparent)
		for p in range(mini(pixel_count, raw.size())):
			var idx := raw[p]
			if idx == 0 and not is_base_opaque:
				continue
			if idx >= palette.size():
				continue
			var c: Color = palette[idx]
			var a := int(round(float(c.a8) * cel_opacity))
			if a <= 0:
				continue
			var off := p * 4
			out[off] = c.r8
			out[off + 1] = c.g8
			out[off + 2] = c.b8
			out[off + 3] = a
	else:
		# RGBA8 cels are stored premultiplied in .px
		for p in range(mini(pixel_count, raw.size() / 4)):
			var off := p * 4
			var pa := raw[off + 3]
			if pa == 0:
				continue
			var a := int(round(float(pa) * cel_opacity))
			if a <= 0:
				continue
			if pa == 255:
				out[off] = raw[off]
				out[off + 1] = raw[off + 1]
				out[off + 2] = raw[off + 2]
			else:
				out[off] = mini(255, int(round(float(raw[off]) * 255.0 / float(pa))))
				out[off + 1] = mini(255, int(round(float(raw[off + 1]) * 255.0 / float(pa))))
				out[off + 2] = mini(255, int(round(float(raw[off + 2]) * 255.0 / float(pa))))
			out[off + 3] = a
	return out


static func _blend_rgba_into(
	src: PackedByteArray,
	dst: PackedByteArray,
	pixel_count: int,
	layer_opacity: float,
	blend_code: int,
	clip_mask: PackedByteArray,
) -> PackedByteArray:
	var own_mask := PackedByteArray()
	own_mask.resize(pixel_count)
	var has_clip := clip_mask.size() == pixel_count
	for p in range(pixel_count):
		var off := p * 4
		var sa_byte := int(round(float(src[off + 3]) * layer_opacity))
		own_mask[p] = sa_byte
		if has_clip:
			sa_byte = int(round(float(sa_byte) * (float(clip_mask[p]) / 255.0)))
		if sa_byte <= 0:
			continue
		var sa := float(sa_byte) / 255.0
		var da := float(dst[off + 3]) / 255.0
		var sr := float(src[off]) / 255.0
		var sg := float(src[off + 1]) / 255.0
		var sb := float(src[off + 2]) / 255.0
		var dr := float(dst[off]) / 255.0
		var dg := float(dst[off + 1]) / 255.0
		var db := float(dst[off + 2]) / 255.0

		var br := _blend_channel(sr, dr, blend_code)
		var bg := _blend_channel(sg, dg, blend_code)
		var bb := _blend_channel(sb, db, blend_code)

		var out_a := sa + da * (1.0 - sa)
		if out_a <= 0.0:
			continue
		var out_r := ((1.0 - sa) * da * dr + (1.0 - da) * sa * sr + sa * da * br) / out_a
		var out_g := ((1.0 - sa) * da * dg + (1.0 - da) * sa * sg + sa * da * bg) / out_a
		var out_b := ((1.0 - sa) * da * db + (1.0 - da) * sa * sb + sa * da * bb) / out_a

		dst[off] = clampi(int(round(out_r * 255.0)), 0, 255)
		dst[off + 1] = clampi(int(round(out_g * 255.0)), 0, 255)
		dst[off + 2] = clampi(int(round(out_b * 255.0)), 0, 255)
		dst[off + 3] = clampi(int(round(out_a * 255.0)), 0, 255)
	return own_mask


static func _blend_channel(s: float, d: float, code: int) -> float:
	match code:
		1: return s * d # Multiply
		2: return 1.0 - (1.0 - s) * (1.0 - d) # Screen
		3: return 2.0 * s * d if d < 0.5 else 1.0 - 2.0 * (1.0 - s) * (1.0 - d) # Overlay
		4: return minf(s, d) # Darken
		5: return maxf(s, d) # Lighten
		8: return 2.0 * s * d if s < 0.5 else 1.0 - 2.0 * (1.0 - s) * (1.0 - d) # Hard Light
		10: return absf(d - s) # Difference
		11: return s + d - 2.0 * s * d # Exclusion
		_: return s


static func _read_entry_model(r: BinaryReader) -> Dictionary:
	var header := r.sub_reader(ENTRY_HEADER_SIZE)
	var size := header.read_u32()
	var entry_type := header.read_u8()
	var content := r.sub_reader(size)
	var id_len := content.read_u8()
	var entry_id := content.read_utf8(id_len)
	return {"entry_type": entry_type, "id": entry_id}


static func _read_frame_model(r: BinaryReader, fallback_idx: int) -> Dictionary:
	var header := r.sub_reader(FRAME_HEADER_SIZE)
	var size := header.read_u32()
	var id_len := header.read_u8()
	var content_id_len := header.read_u8()
	var content := r.sub_reader(size)
	var fid := content.read_utf8(id_len)
	if fid.is_empty():
		fid = "frame_%d" % fallback_idx
	var duration_ms := maxi(20, content.read_u32(100))
	content.read_u8(0) # selected
	var content_id := content.read_utf8(content_id_len)
	var raw_opacity := content.read_f16(2.0) if content.remaining() >= 2 else 2.0
	var opacity := 1.0 if raw_opacity > 1.5 else clampf(raw_opacity, 0.0, 1.0)
	var z_override := content.read_i16(0) if content.remaining() >= 2 else 0
	if content.remaining() >= 8:
		var custom_count := content.read_u64(0)
		for _i in range(custom_count):
			if content.remaining() < 16:
				break
			var ch := content.sub_reader(16)
			var c_size := ch.read_u64(0)
			ch.read_u8(0)
			content.skip(c_size)
	return {
		"id": fid,
		"duration_ms": duration_ms,
		"content_id": content_id,
		"opacity": opacity,
		"z_index": z_override,
	}
