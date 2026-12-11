@tool
extends EditorImportPlugin

const PxBinaryParser = preload("res://addons/pxlb_px_importer/px_binary_parser.gd")

enum ImportMode {
	SPRITE_FRAMES = 0,
	SPRITESHEET_TEXTURE = 1,
	FIRST_FRAME_TEXTURE = 2,
}


func _get_importer_name() -> String:
	return "pxlb.px_importer"


func _get_visible_name() -> String:
	return "PXLB / Pixquare (.px)"


func _get_recognized_extensions() -> PackedStringArray:
	return PackedStringArray(["px"])


func _get_save_extension() -> String:
	return "res"


func _get_resource_type() -> String:
	return "Resource"


func _get_preset_count() -> int:
	return 1


func _get_preset_name(_preset_index: int) -> String:
	return "Default Pixel Art"


func _get_import_options(_path: String, _preset_index: int) -> Array[Dictionary]:
	return [
		{
			"name": "import_mode",
			"default_value": ImportMode.SPRITE_FRAMES,
			"property_hint": PROPERTY_HINT_ENUM,
			"hint_string": "SpriteFrames (Animated),Spritesheet (Texture2D),First Frame (Texture2D)",
		},
		{
			"name": "base_index0_transparent",
			"default_value": true,
		},
		{
			"name": "loop_default_animation",
			"default_value": true,
		},
	]


func _get_option_visibility(_path: String, _option_name: StringName, _options: Dictionary) -> bool:
	return true


func _import(
	source_file: String,
	save_path: String,
	options: Dictionary,
	_platform_variants: Array[String],
	_gen_files: Array[String],
) -> Error:
	var file := FileAccess.open(source_file, FileAccess.READ)
	if file == null:
		return FileAccess.get_open_error()

	var bytes := file.get_buffer(file.get_length())
	file.close()

	var parsed := PxBinaryParser.parse_px(bytes)
	if parsed.has("error"):
		push_error("PXLB .px import failed for %s: %s" % [source_file, parsed["error"]])
		return ERR_FILE_CORRUPT

	var mode: int = int(options.get("import_mode", ImportMode.SPRITE_FRAMES))
	var base_transparent: bool = bool(options.get("base_index0_transparent", true))
	var loop_anim: bool = bool(options.get("loop_default_animation", true))
	var width: int = parsed["width"]
	var height: int = parsed["height"]
	var frame_count: int = maxi(1, parsed["frame_count"])
	var durations: Array = parsed["frame_durations"]

	if mode == ImportMode.FIRST_FRAME_TEXTURE:
		var rgba := PxBinaryParser.composite_frame_rgba8(parsed, 0, base_transparent)
		var img := Image.create_from_data(width, height, false, Image.FORMAT_RGBA8, rgba)
		var tex := ImageTexture.create_from_image(img)
		return ResourceSaver.save(tex, "%s.%s" % [save_path, _get_save_extension()])

	if mode == ImportMode.SPRITESHEET_TEXTURE:
		var sheet := Image.create(width * frame_count, height, false, Image.FORMAT_RGBA8)
		for f in range(frame_count):
			var rgba := PxBinaryParser.composite_frame_rgba8(parsed, f, base_transparent)
			var frame_img := Image.create_from_data(width, height, false, Image.FORMAT_RGBA8, rgba)
			sheet.blit_rect(frame_img, Rect2i(0, 0, width, height), Vector2i(f * width, 0))
		var tex := ImageTexture.create_from_image(sheet)
		return ResourceSaver.save(tex, "%s.%s" % [save_path, _get_save_extension()])

	# SpriteFrames with per-frame durations & Frame Tag animations
	var sprite_frames := SpriteFrames.new()
	var frame_textures: Array[ImageTexture] = []
	for f in range(frame_count):
		var rgba := PxBinaryParser.composite_frame_rgba8(parsed, f, base_transparent)
		var img := Image.create_from_data(width, height, false, Image.FORMAT_RGBA8, rgba)
		frame_textures.append(ImageTexture.create_from_image(img))

	sprite_frames.set_animation_speed("default", 10.0)
	sprite_frames.set_animation_loop("default", loop_anim)
	for f in range(frame_count):
		var dur_ms: float = float(durations[f]) if f < durations.size() else 100.0
		var rel_duration := maxf(0.2, dur_ms / 100.0)
		sprite_frames.add_frame("default", frame_textures[f], rel_duration)

	var tags: Array = parsed["tags"]
	for tag in tags:
		var anim_name: String = str(tag["name"]).strip_edges()
		if anim_name.is_empty() or anim_name == "default":
			continue
		if not sprite_frames.has_animation(anim_name):
			sprite_frames.add_animation(anim_name)
		sprite_frames.set_animation_speed(anim_name, 10.0)
		sprite_frames.set_animation_loop(anim_name, int(tag.get("loop_count", 0)) == 0)
		var start_f := clampi(int(tag["start"]), 0, frame_count - 1)
		var end_f := clampi(int(tag["end"]), start_f, frame_count - 1)
		for f in range(start_f, end_f + 1):
			var dur_ms: float = float(durations[f]) if f < durations.size() else 100.0
			sprite_frames.add_frame(anim_name, frame_textures[f], maxf(0.2, dur_ms / 100.0))

	return ResourceSaver.save(sprite_frames, "%s.%s" % [save_path, _get_save_extension()])
