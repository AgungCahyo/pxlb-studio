@tool
extends EditorPlugin

const PxImportPlugin = preload("res://addons/pxlb_px_importer/px_import_plugin.gd")

var _import_plugin: EditorImportPlugin


func _enter_tree() -> void:
	_import_plugin = PxImportPlugin.new()
	add_import_plugin(_import_plugin)


func _exit_tree() -> void:
	if _import_plugin != null:
		remove_import_plugin(_import_plugin)
		_import_plugin = null
