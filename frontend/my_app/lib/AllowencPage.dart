import 'dart:convert';
import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class AllowancePage extends StatefulWidget {
  @override
  _AllowancePageState createState() => _AllowancePageState();
}

class _AllowancePageState extends State<AllowancePage> {
  static const String _baseUrl = 'https://flash-usdt-i41s.onrender.com';

  final TextEditingController _addressController = TextEditingController();
  final TextEditingController _amountController = TextEditingController();
  bool _isSending = false;

  @override
  void dispose() {
    _addressController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _sendAllowance(BuildContext context) async {
    final String spender = _addressController.text.trim();
    final String amount = _amountController.text.trim();

    if (spender.isEmpty || amount.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter both address and amount')),
      );
      return;
    }

    setState(() {
      _isSending = true;
    });

    try {
      final prefs = await SharedPreferences.getInstance();
      final String? ownerAddress = prefs.getString('address');
      final String? privateKey = prefs.getString('privateKey');
      final String? token = prefs.getString('token');

      final headers = <String, String>{
        'Content-Type': 'application/json',
        if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
      };

      final response = await http.post(
        Uri.parse('$_baseUrl/api/token/approve'),
        headers: headers,
        body: jsonEncode({
          'spender': spender,
          'address': spender,
          'amount': amount,
          if (ownerAddress != null && ownerAddress.isNotEmpty) 'owner': ownerAddress,
          if (privateKey != null && privateKey.isNotEmpty) 'privateKey': privateKey,
        }),
      );

      if (!mounted) return;
      if (response.statusCode >= 200 && response.statusCode < 300) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Allowance response: ${response.body}')),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Backend error (${response.statusCode}): ${response.body}')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error: $e')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _isSending = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool isIOS = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return isIOS
        ? CupertinoPageScaffold(
            backgroundColor: Color.fromARGB(255, 17, 3, 54),
            navigationBar: CupertinoNavigationBar(
              middle: Text('Allowance', style: TextStyle(color: Colors.white)),
            ),
            child: _buildCenterCard(context, isIOS),
          )
        : Scaffold(
            appBar: AppBar(
              title: Text('Allowance', style: TextStyle(color: Colors.white)),
              backgroundColor: Color.fromARGB(255, 41, 2, 90),
            ),
            backgroundColor: Color.fromARGB(255, 17, 3, 54),
            body: _buildCenterCard(context, isIOS),
          );
  }

  Widget _buildCenterCard(BuildContext context, bool isIOS) {
    return Center(
      child: Card(
        color: const Color.fromARGB(255, 5, 42, 72),
        elevation: 10,
        shadowColor: Colors.black,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: _addressController,
                decoration: InputDecoration(
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(15)),
                  filled: true,
                  fillColor: Colors.white,
                  hintText: "Enter Address here..........",
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(15)),
                ),
              ),
              SizedBox(height: 16),
              TextField(
                controller: _amountController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(15)),
                  filled: true,
                  fillColor: Colors.white,
                  hintText: "Enter Amount",
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(15)),
                ),
              ),
              SizedBox(height: 16),
              isIOS
                  ? CupertinoButton.filled(
                      onPressed: _isSending ? null : () => _sendAllowance(context),
                      child: _isSending ? const CupertinoActivityIndicator() : Text('Send'),
                    )
                  : ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.red,
                        elevation: 10,
                        shadowColor: Colors.black,
                      ),
                      onPressed: _isSending ? null : () => _sendAllowance(context),
                      child: _isSending
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            )
                          : Text('Send', style: TextStyle(color: Colors.white)),
                    ),
            ],
          ),
        ),
      ),
    );
  }
}

void main() {
  runApp(MaterialApp(
    home: AllowancePage(),
  ));
}
