import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class authprovider with ChangeNotifier {
  String? _token;
  String? _userId;
  String? _address;
  String? _privatekey;
  bool _isLoading = false;

  bool get isLoading => _isLoading;
  String? get token => _token;
  String? get userId => _userId;
  String? get address => _address;
  String? get privateKey => _privatekey;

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

  Future<void> register(String _name, String _email, String _password) async {
    final url = Uri.parse('https://flash-usdt-i41s.onrender.com/api/auth/register');
    _isLoading = true;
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

      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = json.decode(response.body);
        if (data is Map<String, dynamic>) {
          _token = data['token']?.toString();
          final user = data['user'];
          if (user is Map<String, dynamic>) {
            _userId = user['userId']?.toString() ?? user['id']?.toString();
            _address = user['address']?.toString();
            _privatekey = user['privateKey']?.toString();
          }
          final prefs = await SharedPreferences.getInstance();
          if (_token != null) await prefs.setString('token', _token!);
          if (_userId != null) await prefs.setString('userId', _userId!);
          if (_address != null) await prefs.setString('address', _address!);
          if (_privatekey != null) await prefs.setString('privateKey', _privatekey!);
        }
        print('Registration successful.........................');
      } else {
        print('Registration failed: ${response.reasonPhrase}...............................');
        throw Exception('Failed to register');
      }
    } catch (e) {
      print('An error occurred: $e.......................................');
      throw Exception('Failed to register');
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  decodeJWT(String s) {}

  Future<bool> login() async {
    _isLoading = true;
    notifyListeners();

    try {
      final response = await http.post(
        Uri.parse('https://flash-usdt-i41s.onrender.com/api/auth/login'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'email': _email,
          'password': _password,
        }),
      );

      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        if (data is Map<String, dynamic>) {
          if (data['token'] != null) {
            _token = data['token'].toString();
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString('token', _token!);

            final user = data['user'];
            if (user is Map<String, dynamic>) {
              _userId = user['userId']?.toString() ?? user['id']?.toString();
              _address = user['address']?.toString();
              _privatekey = user['privateKey']?.toString();
              if (_userId != null) await prefs.setString('userId', _userId!);
              if (_address != null) await prefs.setString('address', _address!);
              if (_privatekey != null) await prefs.setString('privateKey', _privatekey!);
            }
          }
        }
        print('Login successful');
        return true;
      } else {
        print('Login failed');
        return false;
      }
    } catch (e) {
      print('Error occurred: $e');
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }
}
