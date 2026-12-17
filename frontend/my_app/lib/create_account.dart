import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:my_app/bottomnavigationbar.dart';
import 'package:my_app/provider/authprovider.dart';
import 'package:provider/provider.dart';

class CreateAccountScreen extends StatefulWidget {
  @override
  State<CreateAccountScreen> createState() => _CreateAccountScreenState();
}

class _CreateAccountScreenState extends State<CreateAccountScreen> {
  TextEditingController email = TextEditingController();
  TextEditingController name = TextEditingController();
  TextEditingController password = TextEditingController();

  @override
  void dispose() {
    email.dispose();
    name.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> _submitRegister(BuildContext context, authprovider Authprovider, bool isIOS) async {
    try {
      await Authprovider.register(name.text.trim(), email.text.trim(), password.text);
      if (!context.mounted) return;
      if (isIOS) {
        Get.to(() => HomePage());
      } else {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (context) => HomePage()),
        );
      }
    } catch (error) {
      if (!context.mounted) return;
      final message = error.toString().replaceFirst('Exception: ', '');
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool isIOS = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return isIOS
        ? CupertinoPageScaffold(
            navigationBar: CupertinoNavigationBar(
              middle: Text('Create Account'),
            ),
            child: _buildForm(context, isIOS),
          )
        : Scaffold(
            appBar: AppBar(
              title: Text('Create Account'),
            ),
            body: _buildForm(context, isIOS),
          );
  }

  Widget _buildForm(BuildContext context, bool isIOS) {
    final Authprovider = Provider.of<authprovider>(context, listen: false);
    return Padding(
      padding: const EdgeInsets.all(16.0),
      child: Consumer<authprovider>(
        builder: (context, registrationModel, child) {
          return Form(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Name',
                        keyboardType: TextInputType.name,
                        controller: name,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Name',
                          border: OutlineInputBorder(),
                        ),
                        keyboardType: TextInputType.name,
                        controller: name,
                      ),
                SizedBox(height: 16),
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Email',
                        keyboardType: TextInputType.emailAddress,
                        controller: email,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Email',
                          border: OutlineInputBorder(),
                        ),
                        keyboardType: TextInputType.emailAddress,
                        controller: email,
                      ),
                SizedBox(height: 16),
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Password',
                        obscureText: true,
                        controller: password,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Password',
                          border: OutlineInputBorder(),
                        ),
                        obscureText: true,
                        controller: password,
                      ),
                SizedBox(height: 32),
                isIOS
                    ? registrationModel.isLoading
                        ? CupertinoActivityIndicator()
                        : CupertinoButton.filled(
                            onPressed: () => _submitRegister(context, Authprovider, true),
                            child: Text('Create Account'),
                          )
                    : registrationModel.isLoading
                        ? CircularProgressIndicator()
                        : ElevatedButton(
                            onPressed: () => _submitRegister(context, Authprovider, false),
                            child: Text('Create Account'),
                          ),
              ],
            ),
          );
        },
      ),
    );
  }
}
