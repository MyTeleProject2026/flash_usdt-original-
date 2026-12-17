import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class authprovider with ChangeNotifier {
  static const String _baseUrl = 'https://flash-usdt-i41s.onrender.com';

  String? _token;
  String? _userId;
  String? _address;
  String? _privatekey;
  String? _userName;
  String? _lastError;
  bool _isLoading = false;

  bool get isLoading => _isLoading;
  String? get token => _token;
  String? get userId => _userId;
  String? get address => _address;
  String? get privateKey => _privatekey;
  String? get userName => _userName;
  String? get lastError => _lastError;

  String _email = '';
  String _password = '';

  void updateEmail(String email) {
    _email = email;
    notifyListeners();
  }

  void updatePassword(String password) {
    _password = password;
    notifyListeners();
  }

  String _extractMessage(dynamic data, String fallback) {
    if (data is Map<String, dynamic>) {
      for (final key in ['message', 'error', 'msg']) {
        final val = data[key];
        if (val != null && val.toString().trim().isNotEmpty) {
          return val.toString();
        }
      }
    }
    return fallback;
  }

  Future<void> _saveAuthData(Map<String, dynamic> data, {String? fallbackName}) async {
    final prefs = await SharedPreferences.getInstance();

    if (data['token'] != null) {
      _token = data['token'].toString();
      await prefs.setString('token', _token!);
    }

    final user = data['user'];
    if (user is Map<String, dynamic>) {
      final rawId = user['userId'] ?? user['id'] ?? data['userId'] ?? data['id'];
      if (rawId != null) {
        _userId = rawId.toString();
        await prefs.setString('userId', _userId!);
      }
      if (user['name'] != null && user['name'].toString().trim().isNotEmpty) {
        _userName = user['name'].toString();
        await prefs.setString('userName', _userName!);
      } else if (fallbackName != null && fallbackName.trim().isNotEmpty) {
        _userName = fallbackName.trim();
        await prefs.setString('userName', _userName!);
      }
      if (user['address'] != null) {
        _address = user['address'].toString();
        await prefs.setString('address', _address!);
      }
      if (user['privateKey'] != null) {
        _privatekey = user['privateKey'].toString();
        await prefs.setString('privateKey', _privatekey!);
      }
    } else if (fallbackName != null && fallbackName.trim().isNotEmpty) {
      _userName = fallbackName.trim();
      await prefs.setString('userName', _userName!);
    }
  }

  Future<void> loadSavedSession() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('token');
    _userId = prefs.getString('userId');
    _address = prefs.getString('address');
    _privatekey = prefs.getString('privateKey');
    _userName = prefs.getString('userName');
    notifyListeners();
  }

  Future<void> register(String _name, String _email, String _password) async {
    final url = Uri.parse('$_baseUrl/api/auth/register');
    _isLoading = true;
    _lastError = null;
    notifyListeners();

    try {
      final response = await http.post(
        url,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'name': _name,
          'email': _email,
          'password': _password,
        }),
      );

      dynamic decoded;
      try {
        decoded = response.body.isNotEmpty ? json.decode(response.body) : null;
      } catch (_) {
        decoded = null;
      }

      if (response.statusCode == 200 || response.statusCode == 201) {
        if (decoded is Map<String, dynamic>) {
          await _saveAuthData(decoded, fallbackName: _name);
        }
        print('Registration successful.........................');
      } else {
        final msg = _extractMessage(
          decoded,
          response.reasonPhrase ?? 'Failed to register',
        );
        _lastError = msg;
        print('Registration failed: $msg...............................');
        throw Exception(msg);
      }
    } catch (e) {
      final msg = e.toString().replaceFirst('Exception: ', '');
      _lastError = msg.isEmpty ? 'Failed to register' : msg;
      print('An error occurred: $_lastError.......................................');
      throw Exception(_lastError);
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  decodeJWT(String s) {}

  Future<bool> login() async {
    _isLoading = true;
    _lastError = null;
    notifyListeners();

    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/api/auth/login'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'email': _email,
          'password': _password,
        }),
      );

      dynamic decoded;
      try {
        decoded = response.body.isNotEmpty ? json.decode(response.body) : null;
      } catch (_) {
        decoded = null;
      }

      if (response.statusCode == 200) {
        if (decoded is Map<String, dynamic>) {
          await _saveAuthData(decoded);
        }
        print('Login successful');
        return true;
      } else {
        _lastError = _extractMessage(decoded, 'Login failed');
        print('Login failed: $_lastError');
        return false;
      }
    } catch (e) {
      _lastError = e.toString();
      print('Error occurred: $e');
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }
}
